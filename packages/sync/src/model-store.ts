import type { AsrFile } from "./asr-manifest";
import { totalBytes } from "./asr-manifest";

/** Where verified bytes live (Cache Storage in the browser, a Map in tests). */
export interface ModelCachePort {
  get(key: string): Promise<Uint8Array | undefined>;
  /** Whether an entry exists, without reading its body (the model is ~66 MB). */
  has(key: string): Promise<boolean>;
  /** Rejects with a `QuotaExceededError`-like error when storage is full. */
  put(key: string, bytes: Uint8Array): Promise<void>;
  delete(key: string): Promise<boolean>;
}

export type ModelStoreErrorCode =
  "http" | "network" | "size" | "hash" | "missing" | "quota" | "storage" | "aborted";

export class ModelStoreError extends Error {
  constructor(
    readonly code: ModelStoreErrorCode,
    readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = "ModelStoreError";
  }
}

export interface ModelStoreDeps {
  /** Same-origin `fetch`. Never given a cross-origin URL: `baseUrl` is ours. */
  readonly fetch: (url: string, init: { signal?: AbortSignal }) => Promise<Response>;
  readonly cache: ModelCachePort;
  /** Lowercase hex SHA-256 (`crypto.subtle` in the browser). */
  readonly sha256: (bytes: Uint8Array) => Promise<string>;
}

export interface DownloadProgress {
  readonly file: string;
  readonly doneBytes: number;
  readonly totalBytes: number;
  /** Bytes fetched by this call only (files already cached are not counted). */
  readonly fetchedBytes: number;
}

export interface ModelStatus {
  readonly cachedFiles: number;
  readonly totalFiles: number;
  readonly missingBytes: number;
  readonly complete: boolean;
}

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof Error && (error.name === "QuotaExceededError" || /quota/i.test(error.message))
  );
}

function isAbort(error: unknown, signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true || (error instanceof Error && error.name === "AbortError");
}

async function readBody(
  response: Response,
  file: AsrFile,
  onBytes: (n: number) => void,
): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? file.bytes);
  if (declared > file.bytes) {
    throw new ModelStoreError("size", file.path, `${file.path}: larger than expected`);
  }
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onBytes(bytes.length);
    return bytes;
  }
  // One preallocated buffer (no chunk list + copy): bounded by the pinned size.
  const bytes = new Uint8Array(file.bytes);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > file.bytes) {
      await reader.cancel();
      throw new ModelStoreError("size", file.path, `${file.path}: larger than expected`);
    }
    bytes.set(value, length);
    length += value.length;
    onBytes(value.length);
  }
  return length === file.bytes ? bytes : bytes.slice(0, length);
}

/**
 * Verifying download/cache for the pinned ASR bundle. Bytes reach the runtime only through
 * `read`, which compares their SHA-256 with the manifest every time (a tampered or corrupt cache
 * entry is dropped and reported as missing). A partial or failed download is never stored.
 */
export class ModelStore {
  constructor(
    private readonly deps: ModelStoreDeps,
    private readonly baseUrl: string,
    private readonly files: readonly AsrFile[],
  ) {}

  private keyOf(file: AsrFile): string {
    return `${this.baseUrl}${file.path}`;
  }

  private async verified(file: AsrFile): Promise<Uint8Array | undefined> {
    const bytes = await this.deps.cache.get(this.keyOf(file));
    return bytes && this.check(file, bytes);
  }

  /** `bytes` if they match the manifest, else the entry is dropped. */
  private async check(file: AsrFile, bytes: Uint8Array): Promise<Uint8Array | undefined> {
    if (bytes.length === file.bytes && (await this.deps.sha256(bytes)) === file.sha256) {
      return bytes;
    }
    await this.deps.cache.delete(this.keyOf(file));
    return undefined;
  }

  /**
   * Cheap: counts present entries without reading them (entries are only stored after
   * verification; `read` checks again). Reading bodies here cost ~80 MB on every player open.
   */
  async status(): Promise<ModelStatus> {
    let cachedFiles = 0;
    let missingBytes = 0;
    for (const file of this.files) {
      if (await this.deps.cache.has(this.keyOf(file))) cachedFiles += 1;
      else missingBytes += file.bytes;
    }
    return {
      cachedFiles,
      totalFiles: this.files.length,
      missingBytes,
      complete: cachedFiles === this.files.length,
    };
  }

  /** Verified bytes of one file: `missing` if absent, `hash` if it failed verification. */
  async read(path: string): Promise<Uint8Array> {
    const file = this.files.find((candidate) => candidate.path === path);
    if (!file) throw new ModelStoreError("missing", path, `${path}: not in the manifest`);
    const stored = await this.deps.cache.get(this.keyOf(file));
    if (!stored) throw new ModelStoreError("missing", path, `${path}: not downloaded`);
    const bytes = await this.check(file, stored); // one read: a second copy would double the peak
    if (!bytes) throw new ModelStoreError("hash", path, `${path}: failed verification, removed`);
    return bytes;
  }

  /** Downloads and verifies what is missing, file by file (a retry resumes at the next file). */
  async download(
    onProgress?: (progress: DownloadProgress) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const total = totalBytes(this.files);
    let done = 0;
    let fetched = 0;
    for (const file of this.files) {
      if (signal?.aborted) throw new ModelStoreError("aborted", file.path, "aborted");
      if (await this.verified(file)) {
        done += file.bytes;
        continue;
      }
      const base = done;
      const bytes = await this.fetchFile(file, signal, (n) => {
        done += n;
        fetched += n;
        onProgress?.({
          file: file.path,
          doneBytes: done,
          totalBytes: total,
          fetchedBytes: fetched,
        });
      });
      fetched += base + file.bytes - done;
      done = base + file.bytes;
      await this.store(file, bytes);
    }
  }

  private async fetchFile(
    file: AsrFile,
    signal: AbortSignal | undefined,
    onBytes: (n: number) => void,
  ): Promise<Uint8Array> {
    let bytes: Uint8Array;
    try {
      const response = await this.deps.fetch(this.keyOf(file), signal ? { signal } : {});
      if (response.redirected && new URL(response.url).origin !== new URL(this.baseUrl).origin) {
        throw new ModelStoreError("http", file.path, `${file.path}: redirected off-origin`);
      }
      if (!response.ok) {
        throw new ModelStoreError("http", file.path, `${file.path}: HTTP ${response.status}`);
      }
      bytes = await readBody(response, file, onBytes);
    } catch (error) {
      if (error instanceof ModelStoreError) throw error;
      if (isAbort(error, signal)) throw new ModelStoreError("aborted", file.path, "aborted");
      throw new ModelStoreError("network", file.path, `${file.path}: download failed`);
    }
    if (bytes.length !== file.bytes) {
      throw new ModelStoreError("size", file.path, `${file.path}: incomplete download`);
    }
    if ((await this.deps.sha256(bytes)) !== file.sha256) {
      throw new ModelStoreError("hash", file.path, `${file.path}: SHA-256 mismatch`);
    }
    return bytes;
  }

  private async store(file: AsrFile, bytes: Uint8Array): Promise<void> {
    try {
      await this.deps.cache.put(this.keyOf(file), bytes);
    } catch (error) {
      await this.deps.cache.delete(this.keyOf(file)).catch(() => false);
      const code = isQuotaError(error) ? "quota" : "storage";
      throw new ModelStoreError(code, file.path, `${file.path}: could not store`);
    }
  }

  /** Deletes every cached file of this bundle. */
  async remove(): Promise<void> {
    for (const file of this.files) await this.deps.cache.delete(this.keyOf(file));
  }
}

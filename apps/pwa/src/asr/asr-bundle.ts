import {
  ASR_MANIFEST,
  type AsrFile,
  type AsrManifest,
  type DownloadProgress,
  ModelStore,
  type ModelStoreDeps,
  type ModelStoreError,
  totalBytes,
} from "@lumiglot/sync";

/**
 * onnxruntime-web builds (single thread): `plain` is CPU only (14 MB); `asyncify` (27 MB) also runs
 * WebGPU, so it is the one downloaded on devices that report a WebGPU adapter (ADR-0004, M7b-T7).
 */
export const ORT_BUILDS = {
  plain: { factory: "ort-wasm-simd-threaded.mjs", binary: "ort-wasm-simd-threaded.wasm" },
  asyncify: {
    factory: "ort-wasm-simd-threaded.asyncify.mjs",
    binary: "ort-wasm-simd-threaded.asyncify.wasm",
  },
} as const;
export type OrtBuild = keyof typeof ORT_BUILDS;
export const ORT_FACTORY = ORT_BUILDS.plain.factory;
export const ORT_BINARY = ORT_BUILDS.plain.binary;

const pick = (files: readonly AsrFile[], path: string): AsrFile => {
  const file = files.find((candidate) => candidate.path === path);
  if (!file) throw new Error(`ASR manifest lacks ${path}`);
  return file;
};

export interface AsrBundleStatus {
  readonly complete: boolean;
  readonly missingBytes: number;
}

export type AsrBundleError = ModelStoreError;

/**
 * The files the app needs on this phone: the model and one onnxruntime WASM binary, both through
 * the verifying `ModelStore` (bytes are only ever handed out after their SHA-256 matched).
 * `preferred` is the build downloaded when none is there yet; a phone that already holds the other
 * build keeps using it (no second download). The factory scripts are not here: they are scripts,
 * loaded by URL from our own origin like the app's own code (a `blob:` copy would need a CSP hole).
 */
export class AsrBundle {
  readonly model: ModelStore;
  readonly runtimes: Readonly<Record<OrtBuild, ModelStore>>;
  readonly totalBytes: number;
  private readonly modelBytes: number;
  private readonly runtimeSizes: Record<OrtBuild, number>;

  constructor(
    deps: ModelStoreDeps,
    siteBase: string,
    readonly preferred: OrtBuild = "plain",
    manifest: AsrManifest = ASR_MANIFEST,
  ) {
    const modelFiles = manifest.modelFiles;
    const store = (build: OrtBuild) =>
      new ModelStore(deps, `${siteBase}asr/ort/`, [
        pick(manifest.runtimeFiles, ORT_BUILDS[build].binary),
      ]);
    this.model = new ModelStore(deps, `${siteBase}asr/model/`, modelFiles);
    this.runtimes = { plain: store("plain"), asyncify: store("asyncify") };
    this.modelBytes = totalBytes(modelFiles);
    const sizeOf = (build: OrtBuild) => pick(manifest.runtimeFiles, ORT_BUILDS[build].binary).bytes;
    this.runtimeSizes = { plain: sizeOf("plain"), asyncify: sizeOf("asyncify") };
    const runtimeFile = pick(manifest.runtimeFiles, ORT_BUILDS[preferred].binary);
    this.totalBytes = this.modelBytes + runtimeFile.bytes;
  }

  /** The build on this device: the preferred one if present, else the other one, else none. */
  async installedBuild(): Promise<OrtBuild | undefined> {
    const other: OrtBuild = this.preferred === "plain" ? "asyncify" : "plain";
    for (const build of [this.preferred, other]) {
      if ((await this.runtimes[build].status()).complete) return build;
    }
    return undefined;
  }

  /** The verifying store of `build`'s binary (`VerifiedFiles.runtime` for the runtime). */
  runtime(build: OrtBuild): ModelStore {
    return this.runtimes[build];
  }

  async status(): Promise<AsrBundleStatus> {
    const [model, build] = await Promise.all([this.model.status(), this.installedBuild()]);
    const runtime = await this.runtimes[build ?? this.preferred].status();
    return {
      complete: model.complete && runtime.complete,
      missingBytes: model.missingBytes + runtime.missingBytes,
    };
  }

  /** Downloads what is missing; `onProgress` gets overall bytes done / total. */
  async download(
    onProgress: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const report = (offset: number) => (progress: DownloadProgress) =>
      onProgress(offset + progress.doneBytes, this.totalBytes);
    await this.model.download(report(0), signal);
    const build = (await this.installedBuild()) ?? this.preferred;
    await this.runtimes[build].download(report(this.modelBytes), signal);
    onProgress(this.totalBytes, this.totalBytes);
  }

  /**
   * Swaps the runtime for `build` (WebGPU needs asyncify): the new binary is downloaded and
   * verified first, the old one is removed only after that; a failure leaves the old one working.
   */
  async switchRuntime(
    build: OrtBuild,
    onProgress: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const store = this.runtimes[build];
    await store.download((p: DownloadProgress) => onProgress(p.doneBytes, p.totalBytes), signal);
    if (!(await store.status()).complete) throw new Error("runtime download incomplete");
    const other: OrtBuild = build === "plain" ? "asyncify" : "plain";
    await this.runtimes[other].remove();
  }

  /** Bytes of `build`'s binary. */
  runtimeBytes(build: OrtBuild): number {
    return this.runtimeSizes[build];
  }

  async remove(): Promise<void> {
    await Promise.all([
      this.model.remove(),
      this.runtimes.plain.remove(),
      this.runtimes.asyncify.remove(),
    ]);
  }
}

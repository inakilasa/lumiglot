import {
  ASR_MANIFEST,
  type AsrFile,
  type AsrManifest,
  type AsrModelId,
  asrModel,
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
 * The files the app needs on this phone: one folder per speech model (ADR-0007) and one shared
 * onnxruntime WASM binary, all through the verifying `ModelStore` (bytes are only ever handed out
 * after their SHA-256 matched). `preferred` is the build downloaded when none is there yet; a phone
 * that already holds the other build keeps using it (no second download). The factory scripts are
 * not here: they are scripts, loaded by URL from our own origin like the app's own code.
 */
export class AsrBundle {
  readonly runtimes: Readonly<Record<OrtBuild, ModelStore>>;
  private readonly models: ReadonlyMap<AsrModelId, ModelStore>;
  private readonly modelSizes: ReadonlyMap<AsrModelId, number>;
  private readonly runtimeSizes: Record<OrtBuild, number>;

  constructor(
    deps: ModelStoreDeps,
    siteBase: string,
    readonly preferred: OrtBuild = "plain",
    private readonly manifest: AsrManifest = ASR_MANIFEST,
  ) {
    const store = (build: OrtBuild) =>
      new ModelStore(deps, `${siteBase}asr/ort/`, [
        pick(manifest.runtimeFiles, ORT_BUILDS[build].binary),
      ]);
    this.runtimes = { plain: store("plain"), asyncify: store("asyncify") };
    this.models = new Map(
      manifest.models.map((m) => [m.id, new ModelStore(deps, `${siteBase}asr/${m.dir}/`, m.files)]),
    );
    this.modelSizes = new Map(manifest.models.map((m) => [m.id, totalBytes(m.files)]));
    const sizeOf = (build: OrtBuild) => pick(manifest.runtimeFiles, ORT_BUILDS[build].binary).bytes;
    this.runtimeSizes = { plain: sizeOf("plain"), asyncify: sizeOf("asyncify") };
  }

  /** The verifying store of `id`'s files (`VerifiedFiles.model` for the runtime). */
  model(id: AsrModelId): ModelStore {
    const store = this.models.get(id);
    if (!store) throw new Error(`ASR manifest lacks ${id}`);
    return store;
  }

  /** Download size of `id` on a device without any runtime yet (model + preferred build). */
  totalBytes(id: AsrModelId): number {
    asrModel(id, this.manifest);
    return (this.modelSizes.get(id) ?? 0) + this.runtimeSizes[this.preferred];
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

  async status(id: AsrModelId): Promise<AsrBundleStatus> {
    const [model, build] = await Promise.all([this.model(id).status(), this.installedBuild()]);
    const runtime = await this.runtimes[build ?? this.preferred].status();
    return {
      complete: model.complete && runtime.complete,
      missingBytes: model.missingBytes + runtime.missingBytes,
    };
  }

  /** The models ready to use on this device (all files and a runtime present). */
  async installed(): Promise<AsrModelId[]> {
    if (!(await this.installedBuild())) return [];
    const ready: AsrModelId[] = [];
    for (const [id, store] of this.models) if ((await store.status()).complete) ready.push(id);
    return ready;
  }

  /** Downloads what `id` lacks (and the runtime if none); `onProgress` gets bytes done / missing. */
  async download(
    id: AsrModelId,
    onProgress: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const model = this.model(id);
    const build = (await this.installedBuild()) ?? this.preferred;
    const modelMissing = (await model.status()).missingBytes;
    const runtimeMissing = (await this.runtimes[build].status()).missingBytes;
    const total = modelMissing + runtimeMissing;
    const report = (offset: number) => (progress: DownloadProgress) =>
      onProgress(Math.min(total, offset + progress.fetchedBytes), total);
    await model.download(report(0), signal);
    if (runtimeMissing > 0) await this.runtimes[build].download(report(modelMissing), signal);
    onProgress(total, total);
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

  /**
   * Deletes every file of `id`, and the leftovers of any other model that is not complete (an
   * interrupted download nobody can use). The shared runtime goes too once no model is left
   * (no orphan files). Resolves true when nothing of the speech bundle is left on the device.
   */
  async remove(id: AsrModelId): Promise<boolean> {
    await this.model(id).remove();
    let kept = false;
    for (const [other, store] of this.models) {
      if (other === id) continue;
      const status = await store.status();
      if (status.complete) kept = true;
      else if (status.cachedFiles > 0) await store.remove();
    }
    if (kept) return false;
    await Promise.all([this.runtimes.plain.remove(), this.runtimes.asyncify.remove()]);
    return true;
  }
}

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

/** onnxruntime-web build used (single thread, CPU WASM): its factory script and its binary. */
export const ORT_FACTORY = "ort-wasm-simd-threaded.mjs";
export const ORT_BINARY = "ort-wasm-simd-threaded.wasm";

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
 * The files the app needs on this phone: the model and the onnxruntime WASM binary, both through
 * the verifying `ModelStore` (bytes are only ever handed out after their SHA-256 matched).
 * The factory script (`ORT_FACTORY`) is not here: it is a script, loaded by URL from our own
 * origin like the app's own code (a `blob:` copy would need a CSP hole).
 */
export class AsrBundle {
  readonly model: ModelStore;
  readonly runtime: ModelStore;
  readonly totalBytes: number;
  private readonly modelBytes: number;

  constructor(deps: ModelStoreDeps, siteBase: string, manifest: AsrManifest = ASR_MANIFEST) {
    const modelFiles = manifest.modelFiles;
    const runtimeFiles = [pick(manifest.runtimeFiles, ORT_BINARY)];
    this.model = new ModelStore(deps, `${siteBase}asr/model/`, modelFiles);
    this.runtime = new ModelStore(deps, `${siteBase}asr/ort/`, runtimeFiles);
    this.modelBytes = totalBytes(modelFiles);
    this.totalBytes = this.modelBytes + totalBytes(runtimeFiles);
  }

  async status(): Promise<AsrBundleStatus> {
    const [model, runtime] = await Promise.all([this.model.status(), this.runtime.status()]);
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
    await this.runtime.download(report(this.modelBytes), signal);
    onProgress(this.totalBytes, this.totalBytes);
  }

  async remove(): Promise<void> {
    await Promise.all([this.model.remove(), this.runtime.remove()]);
  }
}

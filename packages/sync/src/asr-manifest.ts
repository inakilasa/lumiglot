import manifestJson from "./asr-manifest.json";

/** One pinned file of the on-device ASR bundle (ADR-0004 decision 5). */
export interface AsrFile {
  /** Path below the bundle's own folder, e.g. `onnx/encoder_model.onnx`. */
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
}

export interface AsrManifest {
  readonly model: { readonly id: string; readonly repo: string; readonly revision: string };
  /** Model files, served from `<base>/asr/model/`. */
  readonly modelFiles: readonly AsrFile[];
  /** onnxruntime-web files, served from `<base>/asr/ort/`. */
  readonly runtimeFiles: readonly AsrFile[];
}

const SHA256 = /^[0-9a-f]{64}$/;

function toFiles(files: readonly AsrFile[]): AsrFile[] {
  return files.map(({ path, sha256, bytes }) => {
    if (!SHA256.test(sha256) || !Number.isInteger(bytes) || bytes <= 0) {
      throw new Error(`Invalid ASR manifest entry: ${path}`);
    }
    if (path.startsWith("/") || path.split("/").includes("..")) {
      throw new Error(`Unsafe ASR manifest path: ${path}`);
    }
    return { path, sha256, bytes };
  });
}

/** Hashes pinned in git (`asr-manifest.json`); the Pages build and the app both check them. */
export const ASR_MANIFEST: AsrManifest = {
  model: manifestJson.model,
  modelFiles: toFiles(manifestJson.model.files),
  runtimeFiles: toFiles(manifestJson.runtime.files),
};

export function totalBytes(files: readonly AsrFile[]): number {
  return files.reduce((sum, file) => sum + file.bytes, 0);
}

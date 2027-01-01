import type { AsrModel, Transcriber } from "@lumiglot/sync";
import { ORT_BUILDS, type OrtBuild } from "./asr-bundle";
import type { LoadStage } from "./worker-protocol";

/** transformers.js, loaded on demand: its chunk is fetched only when listening with ASR starts. */
export type Runtime = typeof import("@huggingface/transformers");
export const importRuntime = (): Promise<Runtime> => import("@huggingface/transformers");

/** The verified bytes the runtime may use (an `AsrBundle` model + runtime; fakes in tests). */
export interface VerifiedFiles {
  readonly model: { read(path: string): Promise<Uint8Array> };
  readonly runtime: { read(path: string): Promise<Uint8Array> };
}

/** A loaded speech model (Whisper, Moonshine or Citrinet) behind the engine's `Transcriber` port. */
export interface ModelTranscriber extends Transcriber {
  dispose(): Promise<void>;
}

/** Where the model runs: onnxruntime's CPU WASM, or WebGPU (needs the asyncify build). */
export type AsrBackend = "wasm" | "webgpu";

export interface RuntimeChoice {
  readonly backend: AsrBackend;
  readonly build: OrtBuild;
}

/** Keeps per-window memory down: no arena kept across windows, no pre-planned pattern. */
export const SESSION_OPTIONS = { enableCpuMemArena: false, enableMemPattern: false } as const;

/** Both models: encoder fp32 (a quantised encoder breaks in noise, ADR-0004), decoder q8. */
export const MODEL_DTYPE = { encoder_model: "fp32", decoder_model_merged: "q8" } as const;

/**
 * Wires transformers.js to our own files and nothing else (ADR-0004 decision 5):
 * - model files come only from the verifying store, through a custom cache whose `match` re-hashes;
 * - the runtime may not fetch (`env.fetch` rejects) and may not use remote or local-path models;
 * - the WASM binary is handed over as verified bytes, its factory script is loaded by URL from our
 *   origin (`useWasmCache = false`: no `blob:` script, so the CSP needs only `'wasm-unsafe-eval'`).
 */
export async function configureRuntime(
  runtime: Runtime,
  model: AsrModel,
  bundle: VerifiedFiles,
  siteBase: string,
  build: OrtBuild,
  onStage: (stage: LoadStage) => void,
): Promise<void> {
  const { env } = runtime;
  const { repo, revision } = model;
  const prefixes = [
    `${env.remoteHost}${env.remotePathTemplate}`
      .replaceAll("{model}", repo)
      .replaceAll("{revision}", encodeURIComponent(revision)),
    `${env.localModelPath}${repo}/`,
  ];
  env.allowRemoteModels = false;
  // Required to be on while remote is off; a cache miss would "load locally" with `env.fetch`,
  // which rejects below, so nothing is ever requested.
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  env.useCustomCache = true;
  env.fetch = () => Promise.reject(new Error("transformers.js may not fetch on its own"));
  const onnxFiles = model.files.filter((f) => f.path.endsWith(".onnx")).length;
  let onnxRead = 0;
  env.customCache = {
    async match(key) {
      const prefix = prefixes.find((candidate) => key.startsWith(candidate));
      if (!prefix) return undefined;
      try {
        const path = key.slice(prefix.length);
        const bytes = await bundle.model.read(path);
        if (path.endsWith(".onnx") && ++onnxRead === onnxFiles) onStage("create-session");
        return streamOf(bytes);
      } catch {
        return undefined; // missing or failed verification: the loader then fails, never fetches
      }
    },
    async put() {
      // Files are stored by `ModelStore` after verification, never by the runtime.
    },
  };
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error("onnxruntime-web WASM backend missing");
  await configureWasm(wasm, bundle, siteBase, build);
}

/** The settings of onnxruntime's WASM backend the app uses (`env.wasm`, loosely typed upstream). */
export interface WasmSettings {
  numThreads?: number | undefined;
  proxy?: boolean | undefined;
  wasmPaths?: string | { mjs?: string | URL; wasm?: string | URL } | undefined;
  wasmBinary?: ArrayBufferLike | Uint8Array | undefined;
}

/** One thread, no proxy worker, factory script from our origin, WASM binary as verified bytes. */
export async function configureWasm(
  wasm: WasmSettings,
  bundle: VerifiedFiles,
  siteBase: string,
  build: OrtBuild,
): Promise<void> {
  wasm.numThreads = 1; // GitHub Pages cannot send COOP/COEP, so no SharedArrayBuffer
  wasm.proxy = false; // the proxy worker would need a blob: worker
  const { factory, binary } = ORT_BUILDS[build];
  wasm.wasmPaths = { mjs: `${siteBase}asr/ort/${factory}`, wasm: `${siteBase}asr/ort/${binary}` };
  wasm.wasmBinary = await bundle.runtime.read(binary);
}

/** onnxruntime compiled the binary from these bytes; holding them keeps 14–27 MB for nothing. */
export function dropWasmBinary(runtime: Runtime): void {
  const wasm = runtime.env.backends.onnx.wasm;
  if (wasm) delete wasm.wasmBinary;
}

/**
 * The verified bytes as a one-chunk stream: `new Response(bytes)` would copy them first, and the
 * runtime copies them again into its own buffer (iPhone hotfix: one 30 MB copy less per file).
 */
function streamOf(bytes: Uint8Array): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Response(body, { headers: { "content-length": String(bytes.length) } });
}

export function textOf(output: unknown): string {
  const first: unknown = Array.isArray(output) ? output[0] : output;
  if (typeof first === "object" && first !== null && "text" in first) {
    return typeof first.text === "string" ? first.text : "";
  }
  return "";
}

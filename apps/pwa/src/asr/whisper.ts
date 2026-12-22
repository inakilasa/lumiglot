import { ASR_MANIFEST, type Transcriber } from "@lumiglot/sync";
import { ORT_BUILDS, type OrtBuild } from "./asr-bundle";
import type { LoadStage } from "./worker-protocol";

/** transformers.js, loaded on demand: its chunk is fetched only when listening with ASR starts. */
export type Runtime = typeof import("@huggingface/transformers");
export const importRuntime = (): Promise<Runtime> => import("@huggingface/transformers");

/** ≤ 12 s of speech is ~40 words; the cap stops Whisper's repetition loops on noise (ADR-0004). */
const MAX_NEW_TOKENS = 96;

/** The verified bytes the runtime may use (an `AsrBundle`; fakes in tests). */
export interface VerifiedFiles {
  readonly model: { read(path: string): Promise<Uint8Array> };
  readonly runtime: { read(path: string): Promise<Uint8Array> };
}

export interface WhisperTranscriber extends Transcriber {
  dispose(): Promise<void>;
}

/** Where the model runs: onnxruntime's CPU WASM, or WebGPU (needs the asyncify build). */
export type AsrBackend = "wasm" | "webgpu";

export interface RuntimeChoice {
  readonly backend: AsrBackend;
  readonly build: OrtBuild;
}

/**
 * Wires transformers.js to our own files and nothing else (ADR-0004 decision 5):
 * - model files come only from the verifying store, through a custom cache whose `match` re-hashes;
 * - the runtime may not fetch (`env.fetch` rejects) and may not use remote or local-path models;
 * - the WASM binary is handed over as verified bytes, its factory script is loaded by URL from our
 *   origin (`useWasmCache = false`: no `blob:` script, so the CSP needs only `'wasm-unsafe-eval'`).
 */
async function configure(
  runtime: Runtime,
  bundle: VerifiedFiles,
  siteBase: string,
  build: OrtBuild,
  onStage: (stage: LoadStage) => void,
): Promise<void> {
  const { env } = runtime;
  const { repo, revision } = ASR_MANIFEST.model;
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
  let onnxRead = 0;
  env.customCache = {
    async match(key) {
      const prefix = prefixes.find((candidate) => key.startsWith(candidate));
      if (!prefix) return undefined;
      try {
        const path = key.slice(prefix.length);
        const bytes = await bundle.model.read(path);
        if (path.endsWith(".onnx") && ++onnxRead === ONNX_FILES) onStage("create-session");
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
  wasm.numThreads = 1; // GitHub Pages cannot send COOP/COEP, so no SharedArrayBuffer
  wasm.proxy = false; // the proxy worker would need a blob: worker
  const { factory, binary } = ORT_BUILDS[build];
  wasm.wasmPaths = { mjs: `${siteBase}asr/ort/${factory}`, wasm: `${siteBase}asr/ort/${binary}` };
  wasm.wasmBinary = await bundle.runtime.read(binary);
}

/** The ONNX graphs the pipeline reads; once all are read it builds the sessions. */
const ONNX_FILES = ASR_MANIFEST.modelFiles.filter((f) => f.path.endsWith(".onnx")).length;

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

/** Keeps per-window memory down: no arena kept across windows, no pre-planned pattern. */
const SESSION_OPTIONS = { enableCpuMemArena: false, enableMemPattern: false } as const;

function textOf(output: unknown): string {
  const first: unknown = Array.isArray(output) ? output[0] : output;
  if (typeof first === "object" && first !== null && "text" in first) {
    return typeof first.text === "string" ? first.text : "";
  }
  return "";
}

/** Whisper takes the language of the film; BCP 47 "en-US" → "en". */
const whisperLanguage = (tag: string): string => (tag.split("-")[0] ?? tag).toLowerCase();

/**
 * `siteBase`: absolute URL of the app root, ending in "/". WebGPU only runs on the asyncify build
 * (the plain one is CPU only); the same 66 MB model files serve both backends.
 */
export async function createWhisperTranscriber(
  bundle: VerifiedFiles,
  siteBase: string,
  choice: RuntimeChoice = { backend: "wasm", build: "plain" },
  loadRuntime: () => Promise<Runtime> = importRuntime,
  onStage: (stage: LoadStage) => void = () => undefined,
): Promise<WhisperTranscriber> {
  if (choice.backend === "webgpu" && choice.build !== "asyncify") {
    throw new Error("WebGPU needs the asyncify onnxruntime build");
  }
  const runtime = await loadRuntime();
  onStage("read-files");
  await configure(runtime, bundle, siteBase, choice.build, onStage);
  const asr = await runtime.pipeline("automatic-speech-recognition", ASR_MANIFEST.model.repo, {
    device: choice.backend,
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    revision: ASR_MANIFEST.model.revision,
    session_options: SESSION_OPTIONS,
  });
  // onnxruntime compiled the binary from these bytes; holding them would keep 14–27 MB for nothing.
  const wasm = runtime.env.backends.onnx.wasm;
  if (wasm) delete wasm.wasmBinary;
  return {
    async transcribe(pcm, language, signal) {
      if (signal.aborted) throw new Error("aborted");
      const output: unknown = await asr(pcm, {
        language: whisperLanguage(language),
        task: "transcribe",
        max_new_tokens: MAX_NEW_TOKENS,
      });
      if (signal.aborted) throw new Error("aborted");
      return textOf(output);
    },
    async dispose() {
      await asr.dispose();
    },
  };
}

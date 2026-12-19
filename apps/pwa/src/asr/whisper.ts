import { ASR_MANIFEST, type Transcriber } from "@lumiglot/sync";
import { ORT_BINARY, ORT_FACTORY } from "./asr-bundle";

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

/**
 * Wires transformers.js to our own files and nothing else (ADR-0004 decision 5):
 * - model files come only from the verifying store, through a custom cache whose `match` re-hashes;
 * - the runtime may not fetch (`env.fetch` rejects) and may not use remote or local-path models;
 * - the WASM binary is handed over as verified bytes, its factory script is loaded by URL from our
 *   origin (`useWasmCache = false`: no `blob:` script, so the CSP needs only `'wasm-unsafe-eval'`).
 */
async function configure(runtime: Runtime, bundle: VerifiedFiles, siteBase: string): Promise<void> {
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
  env.customCache = {
    async match(key) {
      const prefix = prefixes.find((candidate) => key.startsWith(candidate));
      if (!prefix) return undefined;
      try {
        const bytes = await bundle.model.read(key.slice(prefix.length));
        return new Response(bytes as Uint8Array<ArrayBuffer>, {
          headers: { "content-length": String(bytes.length) },
        });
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
  wasm.wasmPaths = {
    mjs: `${siteBase}asr/ort/${ORT_FACTORY}`,
    wasm: `${siteBase}asr/ort/${ORT_BINARY}`,
  };
  wasm.wasmBinary = await bundle.runtime.read(ORT_BINARY);
}

function textOf(output: unknown): string {
  const first: unknown = Array.isArray(output) ? output[0] : output;
  if (typeof first === "object" && first !== null && "text" in first) {
    return typeof first.text === "string" ? first.text : "";
  }
  return "";
}

/** Whisper takes the language of the film; BCP 47 "en-US" → "en". */
const whisperLanguage = (tag: string): string => (tag.split("-")[0] ?? tag).toLowerCase();

/** `siteBase`: absolute URL of the app root, ending in "/". */
export async function createWhisperTranscriber(
  bundle: VerifiedFiles,
  siteBase: string,
  loadRuntime: () => Promise<Runtime> = importRuntime,
): Promise<WhisperTranscriber> {
  const runtime = await loadRuntime();
  await configure(runtime, bundle, siteBase);
  const asr = await runtime.pipeline("automatic-speech-recognition", ASR_MANIFEST.model.repo, {
    device: "wasm",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    revision: ASR_MANIFEST.model.revision,
  });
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

/**
 * A transcriber that loads the model in the background on first use. Listening starts at once on
 * the envelope; if the model cannot load, each question fails and the engine stops asking
 * (envelope-only fallback). `dispose` frees the model when listening stops.
 */
export function lazyTranscriber(
  create: () => Promise<WhisperTranscriber>,
  onLoadError: () => void = () => undefined,
): WhisperTranscriber {
  let loading: Promise<WhisperTranscriber> | undefined;
  const load = () => {
    loading ??= create();
    return loading;
  };
  load().catch(onLoadError);
  return {
    async transcribe(pcm, language, signal) {
      return (await load()).transcribe(pcm, language, signal);
    },
    async dispose() {
      const loaded = await loading?.catch(() => undefined);
      await loaded?.dispose();
    },
  };
}

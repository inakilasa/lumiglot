// M5-T2 spike: load a Whisper model with transformers.js and time it. Benchmark only.
import { type DataType, env, pipeline } from "@huggingface/transformers";
import { guardMoonshineText, moonshineTokenCap } from "@lumiglot/sync";

export type Device = "wasm" | "webgpu";

export interface ModelConfig {
  id: string;
  /** Hugging Face repo with ONNX weights (Xenova/* conversions are Apache-2.0, ADR-0004). */
  repo: string;
  device: Device;
  dtype: DataType | Record<string, DataType>;
  multilingual: boolean;
  /** Moonshine (ADR-0007): English only, cost follows the audio, the app's guards applied. */
  moonshine?: boolean;
}

/** Commits checked 2026-12-16 (ADR-0004): every device loads the same files. */
const REVISIONS: Record<string, string> = {
  "Xenova/whisper-tiny": "5332fcc35e32a33b86612b9a57a89be7906102b1",
  "Xenova/whisper-tiny.en": "79fb389fc764e7c395bd330e9531d9d32ada7049",
  "Xenova/whisper-base": "64da57285918e20ea79ea5c88eed7197933abaa8",
  // ADR-0007: the revision pinned in packages/sync/src/asr-manifest.json (MIT, checked 2026-12-22).
  "onnx-community/moonshine-tiny-ONNX": "a6da1241cd305dcd64eab1edbd615f2bb9aabb95",
};

export const CONFIGS: ModelConfig[] = [
  {
    id: "moonshine-tiny-wasm",
    repo: "onnx-community/moonshine-tiny-ONNX",
    device: "wasm",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    multilingual: false,
    moonshine: true,
  },
  {
    id: "tiny-q8-wasm",
    repo: "Xenova/whisper-tiny",
    device: "wasm",
    dtype: "q8",
    multilingual: true,
  },
  {
    id: "tiny.en-q8-wasm",
    repo: "Xenova/whisper-tiny.en",
    device: "wasm",
    dtype: "q8",
    multilingual: false,
  },
  {
    id: "base-q8-wasm",
    repo: "Xenova/whisper-base",
    device: "wasm",
    dtype: "q8",
    multilingual: true,
  },
  {
    id: "tiny-fp32enc-wasm",
    repo: "Xenova/whisper-tiny",
    device: "wasm",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    multilingual: true,
  },
  {
    id: "tiny.en-fp32enc-wasm",
    repo: "Xenova/whisper-tiny.en",
    device: "wasm",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    multilingual: false,
  },
  {
    id: "base-fp32enc-wasm",
    repo: "Xenova/whisper-base",
    device: "wasm",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    multilingual: true,
  },
  {
    id: "tiny-fp32enc-webgpu",
    repo: "Xenova/whisper-tiny",
    device: "webgpu",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q8" },
    multilingual: true,
  },
  {
    id: "tiny-webgpu",
    repo: "Xenova/whisper-tiny",
    device: "webgpu",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q4" },
    multilingual: true,
  },
  {
    id: "base-webgpu",
    repo: "Xenova/whisper-base",
    device: "webgpu",
    dtype: { encoder_model: "fp32", decoder_model_merged: "q4" },
    multilingual: true,
  },
];

export interface LoadedModel {
  config: ModelConfig;
  loadMs: number;
  /** Sum of the model files' sizes reported by the loader (download size when cold). */
  modelBytes: number;
  /** `raw`: Moonshine's text before the app's guards (same as `text` for Whisper). */
  transcribe(audio: Float32Array): Promise<{ text: string; raw: string; ms: number }>;
  dispose(): Promise<void>;
}

/** Runtime served from our own origin, never from a CDN (same as production must do). */
export function configureRuntime(ortBase: string, threads: number): void {
  env.allowLocalModels = false;
  // Load onnxruntime's JS factory from its URL, not re-wrapped as a blob: script (CSP, ADR-0004).
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error("onnxruntime-web WASM backend missing");
  wasm.wasmPaths = {
    mjs: `${ortBase}ort-wasm-simd-threaded.asyncify.mjs`,
    wasm: `${ortBase}ort-wasm-simd-threaded.asyncify.wasm`,
  };
  wasm.numThreads = threads;
}

interface ProgressInfo {
  status: string;
  file?: string;
  total?: number;
}

function isProgressInfo(value: unknown): value is ProgressInfo {
  return typeof value === "object" && value !== null && "status" in value;
}

function textOf(output: unknown): string {
  const first: unknown = Array.isArray(output) ? output[0] : output;
  if (typeof first === "object" && first !== null && "text" in first) {
    return typeof first.text === "string" ? first.text : "";
  }
  return "";
}

export async function loadModel(config: ModelConfig, language = "english"): Promise<LoadedModel> {
  const sizes = new Map<string, number>();
  const started = performance.now();
  const asr = await pipeline("automatic-speech-recognition", config.repo, {
    device: config.device,
    dtype: config.dtype,
    revision: REVISIONS[config.repo] ?? "main",
    progress_callback: (info: unknown) => {
      if (isProgressInfo(info) && info.file && info.total) sizes.set(info.file, info.total);
    },
  });
  const loadMs = performance.now() - started;
  // ≤ 12 s of speech is ~40 words; the cap stops Whisper's repetition loops on noise.
  const limits = { max_new_tokens: 96 };
  const generate = config.multilingual ? { ...limits, language, task: "transcribe" } : limits;
  return {
    config,
    loadMs,
    modelBytes: [...sizes.values()].reduce((a, b) => a + b, 0),
    async transcribe(audio) {
      const t0 = performance.now();
      if (config.moonshine) {
        // Same guards as apps/pwa/src/asr/moonshine.ts (ADR-0007).
        const cap = moonshineTokenCap(audio.length);
        const raw = cap === 0 ? "" : textOf(await asr(audio, { max_new_tokens: cap })).trim();
        const ms = performance.now() - t0;
        return { text: guardMoonshineText(raw, audio.length), raw, ms };
      }
      const output: unknown = await asr(audio, generate);
      const text = textOf(output).trim();
      return { text, raw: text, ms: performance.now() - t0 };
    },
    dispose: () => asr.dispose(),
  };
}

export function backendInfo(): Record<string, unknown> {
  return {
    userAgent: navigator.userAgent,
    hardwareConcurrency: navigator.hardwareConcurrency,
    crossOriginIsolated: globalThis.crossOriginIsolated === true,
    webgpu: "gpu" in navigator,
  };
}

/** WebGPU present AND an adapter is granted (headless/software often has none). */
export async function webgpuAdapter(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000));
    return (await Promise.race([gpu.requestAdapter(), timeout])) !== null;
  } catch {
    return false;
  }
}

/** Decode any audio file the browser can read to 16 kHz mono. */
export async function decode16k(bytes: ArrayBuffer): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, 1, 16_000);
  const buffer = await context.decodeAudioData(bytes);
  return buffer.getChannelData(0);
}

import type { AsrBundleStatus } from "./asr-bundle";
import type { TranscriberHooks } from "./asr-runtime-types";
import type { WhisperTranscriber } from "./whisper";

/** What the UI needs from on-device speech recognition; `fake-asr.ts` stands in for e2e tests. */
export interface AsrService {
  readonly totalBytes: number;
  status(): Promise<AsrBundleStatus>;
  download(onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<void>;
  remove(): Promise<void>;
  /** Listening is open with a downloaded model: load it in its worker now (never opens the mic). */
  warm(): void;
  /** Listening closed: the model may be freed (each `warm` is matched by one `release`). */
  release(): void;
  /**
   * On a device with a WebGPU adapter that holds the CPU-only runtime: the size of the optional
   * WebGPU runtime (asyncify build), else null. Never downloaded without a tap.
   */
  gpuUpgrade(): Promise<{ bytes: number } | null>;
  /** Downloads + verifies the WebGPU runtime, then drops the CPU-only one; failure keeps it. */
  downloadGpuUpgrade(
    onProgress: (done: number, total: number) => void,
    signal: AbortSignal,
  ): Promise<void>;
  /** Uses the (warming) model; `hooks.onUnavailable` fires if it cannot load or stops working. */
  createTranscriber(hooks: TranscriberHooks): WhisperTranscriber;
}

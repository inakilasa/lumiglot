import type { AsrBundleStatus } from "./asr-bundle";
import type { TranscriberHooks } from "./asr-runtime-types";
import type { CrashStage } from "./crash-guard";
import type { WhisperTranscriber } from "./whisper";

/** What the UI needs from on-device speech recognition; `fake-asr.ts` stands in for e2e tests. */
export interface AsrService {
  readonly totalBytes: number;
  status(): Promise<AsrBundleStatus>;
  download(onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<void>;
  remove(): Promise<void>;
  /** Frees the model now (listening closed). Nothing loads it except a session (iPhone hotfix). */
  release(): void;
  /** The previous page died with the model loading or running: listen without it until cleared. */
  previousCrash(): CrashStage | undefined;
  /** The user tries the model again. */
  clearCrash(): void;
  /**
   * On a device that may use WebGPU (adapter, not an iPhone/iPad) and has not asked for it: the
   * bytes still to download for it (0 if the WebGPU runtime is already there), else null.
   */
  gpuUpgrade(): Promise<{ bytes: number } | null>;
  /**
   * The user asked for WebGPU: downloads + verifies its runtime if needed, then drops the CPU-only
   * one (a failure keeps it) and remembers the request.
   */
  downloadGpuUpgrade(
    onProgress: (done: number, total: number) => void,
    signal: AbortSignal,
  ): Promise<void>;
  /**
   * Loads the model for a session (marked for the crash guard); `hooks.onUnavailable` fires if it
   * cannot load or stops working.
   */
  createTranscriber(hooks: TranscriberHooks): WhisperTranscriber;
}

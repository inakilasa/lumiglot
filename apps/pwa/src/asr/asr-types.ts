import type { AsrModelId } from "@lumiglot/sync";
import type { AsrBundleStatus } from "./asr-bundle";
import type { TranscriberHooks } from "./asr-runtime-types";
import type { CrashStage } from "./crash-guard";
import type { ModelTranscriber } from "./whisper";

/**
 * What the UI needs from on-device speech recognition; `fake-asr.ts` stands in for e2e tests.
 * Every model call names the model (ADR-0007: Whisper tiny, Moonshine tiny for English films).
 */
export interface AsrService {
  /** Download size of `id` (model files + the runtime if this device has none yet). */
  totalBytes(id: AsrModelId): number;
  /** Models ready to use on this device. */
  installed(): Promise<AsrModelId[]>;
  status(id: AsrModelId): Promise<AsrBundleStatus>;
  download(
    id: AsrModelId,
    onProgress: (done: number, total: number) => void,
    signal: AbortSignal,
  ): Promise<void>;
  /** Deletes every file of `id` (and the shared runtime and code cache with the last model). */
  remove(id: AsrModelId): Promise<void>;
  /** Frees the model now (listening closed). Nothing loads it except a session (iPhone hotfix). */
  release(): void;
  /** The previous page died with the model loading or running: listen without it until cleared. */
  previousCrash(): CrashStage | undefined;
  /** The user tries the model again. */
  clearCrash(): void;
  /**
   * For Whisper on a device that may use WebGPU (adapter, not an iPhone/iPad) and has not asked
   * for it: the bytes still to download for it (0 if the WebGPU runtime is already there), else
   * null (always null for Moonshine, which runs on WASM only).
   */
  gpuUpgrade(id: AsrModelId): Promise<{ bytes: number } | null>;
  /**
   * The user asked for WebGPU: downloads + verifies its runtime if needed, then drops the CPU-only
   * one (a failure keeps it) and remembers the request.
   */
  downloadGpuUpgrade(
    onProgress: (done: number, total: number) => void,
    signal: AbortSignal,
  ): Promise<void>;
  /**
   * Loads `id` for a session (marked for the crash guard); `hooks.onUnavailable` fires if it
   * cannot load or stops working.
   */
  createTranscriber(id: AsrModelId, hooks: TranscriberHooks): ModelTranscriber;
}

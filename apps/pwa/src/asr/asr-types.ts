import type { AsrBundleStatus } from "./asr-bundle";
import type { WhisperTranscriber } from "./whisper";

/** What the UI needs from on-device speech recognition; `fake-asr.ts` stands in for e2e tests. */
export interface AsrService {
  readonly totalBytes: number;
  status(): Promise<AsrBundleStatus>;
  download(onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<void>;
  remove(): Promise<void>;
  /** Starts loading the model in the background; the transcriber is usable at once. */
  createTranscriber(onLoadError: () => void): WhisperTranscriber;
}

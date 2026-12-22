import type { OrtBuild } from "./asr-bundle";
import type { AsrFacts } from "./asr-facts";
import type { ChoiceStore } from "./backend-choice";
import type { CrashGuard } from "./crash-guard";
import type { WorkerLike } from "./worker-engine";

export interface AsrRuntimeDeps {
  spawn(): WorkerLike;
  installedBuild(): Promise<OrtBuild | undefined>;
  hasWebGpuAdapter(): Promise<boolean>;
  /** The user asked for WebGPU ("Try graphics acceleration") and this is not an iPhone/iPad. */
  webgpuAllowed(): boolean;
  /** The "model loading or running" mark that survives the page being killed (iOS). */
  guard?: Pick<CrashGuard, "arm" | "disarm">;
  loadClip(): Promise<Float32Array | undefined>;
  choices: ChoiceStore;
  /** Free the model this long after the last session ended (or after an unused warm-up). */
  idleMs?: number;
  /** Measure WebGPU (if untested) only after this long warm and without a session. */
  probeAfterMs?: number;
}

export interface TranscriberHooks {
  /** The model could not load or the worker died: the session falls back to the envelope. */
  onUnavailable(): void;
  /** Backend, load time and time per window, for the diagnostics report. */
  onFacts?(facts: AsrFacts): void;
}

export const ASR_IDLE_MS = 120_000;
export const ASR_PROBE_AFTER_MS = 20_000;

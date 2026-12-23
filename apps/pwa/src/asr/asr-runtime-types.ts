import type { OrtBuild } from "./asr-bundle";
import type { AsrFacts } from "./asr-facts";
import type { ChoiceStore } from "./backend-choice";
import type { CrashStage } from "./crash-guard";
import type { WorkerLike } from "./worker-engine";

/** The crash guard bound to the model the runtime holds (the service knows which). */
export interface StageGuard {
  arm(stage: Exclude<CrashStage, "unknown">): void;
  disarm(): void;
}

export interface AsrRuntimeDeps {
  spawn(): WorkerLike;
  installedBuild(): Promise<OrtBuild | undefined>;
  hasWebGpuAdapter(): Promise<boolean>;
  /** The user asked for WebGPU ("Try graphics acceleration") and this is not an iPhone/iPad. */
  webgpuAllowed(): boolean;
  /** The "model loading or running" mark that survives the page being killed (iOS). */
  guard?: StageGuard;
  loadClip(): Promise<Float32Array | undefined>;
  choices: ChoiceStore;
  /** Free the model this long after the last session ended (or after an unused warm-up). */
  idleMs?: number;
  /** Measure WebGPU (if untested) only after this long warm and without a session. */
  probeAfterMs?: number;
  /** Free the model this long after a session's last window (it reloads for the next one). */
  sessionIdleMs?: number;
}

export interface TranscriberHooks {
  /** The model could not load or the worker died: the session falls back to the envelope. */
  onUnavailable(): void;
  /** Backend, load time and time per window, for the diagnostics report. */
  onFacts?(facts: AsrFacts): void;
  /** One real window ran: its time (ms) and its audio (samples at 16 kHz), for the speed check. */
  onWindow?(ms: number, samples: number): void;
}

/** After the last session (iPhone hotfix: was 2 min; Stop then Start within it skips a reload). */
export const ASR_IDLE_MS = 30_000;
export const ASR_PROBE_AFTER_MS = 20_000;
/**
 * During a session, the model is freed this long after its last window (iPhone hotfix): after the
 * lock the follow loop asks rarely, and its questions keep 20 s of audio, so a reload (a few s)
 * still answers them. Less time with ~0.7–1 GB in memory, the peak itself is unchanged.
 */
export const ASR_SESSION_IDLE_MS = 30_000;

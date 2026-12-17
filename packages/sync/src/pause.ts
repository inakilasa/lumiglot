import type { Cue } from "@lumiglot/core";
import { cueActivity } from "./cue-activity";

/**
 * Pause detection (docs/ARCHITECTURE.md "Sync design (M5)" step 4): the film is paused (or
 * muted) when the subtitles say people should have been talking for a while and the mic heard
 * no speech since. A silent scene has no cues, so it is never taken for a pause.
 */
export interface PauseOptions {
  /** Frame step of the speech activity (the VAD `frameMs`). */
  frameMs: number;
  /** Activity at or above this is speech. */
  speechThreshold: number;
  /** Shorter speech runs (a door slam, a cough) do not count as heard speech. */
  minSpeechRunMs: number;
  /** How far the lock may be off: expected speech this close to the last heard speech is ignored. */
  toleranceMs: number;
  /** Expected-but-unheard speech needed to call it a pause. */
  minMissedSpeechMs: number;
}

export const DEFAULT_PAUSE_OPTIONS: PauseOptions = {
  frameMs: 20,
  speechThreshold: 0.5,
  minSpeechRunMs: 300,
  toleranceMs: 1_500,
  minMissedSpeechMs: 4_000,
};

export type PauseEvidence =
  /**
   * No speech heard since `silentSinceMs` (ms from the window start) although the cues expect
   * `missedSpeechMs` of it. The film stopped somewhere after `silentSinceMs`: freeze the clock
   * there (the earliest point consistent with what was heard).
   */
  | { kind: "paused"; silentSinceMs: number; missedSpeechMs: number }
  /** Speech was heard recently enough, or the cues expect too little: no reason to freeze. */
  | { kind: "playing"; missedSpeechMs: number };

/**
 * `activity`: smoothed speech activity heard, whose first frame the current lock places at media
 * time `expectedStartMs`. Pure, linear in the window length.
 */
export function pauseEvidence(
  activity: Float32Array,
  cues: readonly Cue[],
  expectedStartMs: number,
  options: Partial<PauseOptions> = {},
): PauseEvidence {
  const o = { ...DEFAULT_PAUSE_OPTIONS, ...options };
  if (!validOptions(o, expectedStartMs))
    throw new RangeError("pauseEvidence: options must be finite and > 0");
  const silentFrom = lastSpeechEnd(activity, o);
  const fromMs = expectedStartMs + silentFrom * o.frameMs + o.toleranceMs;
  const toMs = expectedStartMs + activity.length * o.frameMs;
  const expected = fromMs < toMs ? cueActivity(cues, fromMs, toMs, o.frameMs) : new Float32Array();
  let missedFrames = 0;
  for (const v of expected) if (v >= 0.5) missedFrames++;
  const missedSpeechMs = missedFrames * o.frameMs;
  if (missedSpeechMs < o.minMissedSpeechMs) return { kind: "playing", missedSpeechMs };
  return { kind: "paused", silentSinceMs: silentFrom * o.frameMs, missedSpeechMs };
}

/** Frame index just after the last speech run of at least `minSpeechRunMs`; 0 if none. */
function lastSpeechEnd(activity: Float32Array, o: PauseOptions): number {
  const minRun = Math.max(1, Math.round(o.minSpeechRunMs / o.frameMs));
  let run = 0;
  for (let i = activity.length - 1; i >= 0; i--) {
    if ((activity[i] ?? 0) >= o.speechThreshold) {
      run++;
      if (run >= minRun) return i + run;
    } else run = 0;
  }
  return 0;
}

function validOptions(o: PauseOptions, expectedStartMs: number): boolean {
  return (
    Number.isFinite(expectedStartMs) &&
    o.frameMs > 0 &&
    Number.isFinite(o.frameMs) &&
    Number.isFinite(o.speechThreshold) &&
    o.minSpeechRunMs >= 0 &&
    o.toleranceMs >= 0 &&
    Number.isFinite(o.toleranceMs) &&
    o.minMissedSpeechMs > 0 &&
    Number.isFinite(o.minMissedSpeechMs)
  );
}

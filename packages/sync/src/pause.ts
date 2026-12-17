import type { Cue } from "@lumiglot/core";
import { ALIGN_LIMITS } from "./align";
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
   * there (the earliest point consistent with what was heard). `null`: no speech in the whole
   * window, the pause began before it; keep an earlier freeze point (a sliding window would
   * otherwise move it forward on every check).
   */
  | { kind: "paused"; silentSinceMs: number | null; missedSpeechMs: number }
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
  const lastSpeech = lastSpeechEnd(activity, o);
  const silentFrom = lastSpeech ?? 0;
  const fromMs = expectedStartMs + silentFrom * o.frameMs + o.toleranceMs;
  const toMs = expectedStartMs + activity.length * o.frameMs;
  const expected = fromMs < toMs ? cueActivity(cues, fromMs, toMs, o.frameMs) : new Float32Array();
  let missedFrames = 0;
  for (const covered of expected) if (covered > 0) missedFrames++;
  const missedSpeechMs = missedFrames * o.frameMs;
  if (missedSpeechMs < o.minMissedSpeechMs) return { kind: "playing", missedSpeechMs };
  const silentSinceMs = lastSpeech === undefined ? null : lastSpeech * o.frameMs;
  return { kind: "paused", silentSinceMs, missedSpeechMs };
}

/** Frame index just after the last speech run of at least `minSpeechRunMs`, if any. */
export function lastSpeechEnd(
  activity: Float32Array,
  o: Pick<PauseOptions, "frameMs" | "speechThreshold" | "minSpeechRunMs">,
): number | undefined {
  const minRun = Math.max(1, Math.round(o.minSpeechRunMs / o.frameMs));
  let run = 0;
  for (let i = activity.length - 1; i >= 0; i--) {
    if ((activity[i] ?? 0) >= o.speechThreshold) {
      run++;
      if (run >= minRun) return i + run;
    } else run = 0;
  }
  return undefined;
}

function validOptions(o: PauseOptions, expectedStartMs: number): boolean {
  return (
    Number.isFinite(expectedStartMs) &&
    Number.isFinite(o.frameMs) &&
    o.frameMs >= ALIGN_LIMITS.minFrameMs &&
    o.speechThreshold > 0 &&
    o.speechThreshold <= 1 &&
    Number.isFinite(o.minSpeechRunMs) &&
    o.minSpeechRunMs >= 0 &&
    o.toleranceMs >= 0 &&
    Number.isFinite(o.toleranceMs) &&
    o.minMissedSpeechMs > 0 &&
    Number.isFinite(o.minMissedSpeechMs)
  );
}

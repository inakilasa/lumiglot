import { type PauseOptions, pauseEvidence } from "../pause";
import { DEFAULT_VAD_OPTIONS, detectSpeech, smoothActivity } from "../vad";
import { type VerifyOptions, verifyLock } from "../verify";
import { WRONG_LOCK_MS } from "./bench";
import { CLIP_RATE, CLIPS, type ClipSpec, renderClip } from "./clips";
import type { FilmPlan } from "./film";
import { createRng } from "./rng";
import { roomNoise } from "./room";

const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;
/** The app's VAD runs all the time: drop this much of each render so it is warmed up. */
const WARMUP_MS = 5_000;

/** Positions of the verify / pause grids: `45 000 + k × 171 377` ms (the dense ADR-0003 grid). */
export function verifyPositions(trials: number): number[] {
  return Array.from({ length: trials }, (_, k) => 45_000 + k * 171_377);
}

/**
 * Smoothed speech activity of `windowMs` heard from media time `startMs`. With `pauseAtMs`,
 * the TV goes quiet that far into the window (only room noise is left).
 */
export function heardActivity(
  film: FilmPlan,
  clip: ClipSpec,
  startMs: number,
  windowMs: number,
  pauseAtMs?: number,
): Float32Array {
  const durationMs = WARMUP_MS + windowMs;
  const audio = renderClip(film, { ...clip, mediaStartMs: startMs - WARMUP_MS, durationMs });
  if (pauseAtMs !== undefined) {
    const from = Math.round(((WARMUP_MS + pauseAtMs) * CLIP_RATE) / 1000);
    const noise = roomNoise(createRng(startMs), CLIP_RATE, audio.length - from, clip.noiseDb);
    audio.set(noise, from);
  }
  return smoothActivity(detectSpeech(audio, CLIP_RATE)).subarray(WARMUP_MS / FRAME_MS);
}

export interface VerifyBenchRow {
  clip: string;
  windowSec: number;
  /** Offset of the lock from the truth (ms): small = drift, large = a seek / wrong lock. */
  lockErrorMs: number;
  trials: number;
  confirmed: number;
  mismatch: number;
  unsure: number;
  /** Confirmed, but the corrected position is still > `WRONG_LOCK_MS` off: must stay 0. */
  wrongConfirms: number;
  /**
   * Confirmed, and the correction left the error larger than leaving the lock alone, by more
   * than the envelope's own precision (`WORSE_SLACK_MS`).
   */
  worseAfter: number;
  /** Mismatches that pointed at the true position (±`WRONG_LOCK_MS`). */
  mismatchAtTruth: number;
  /** Median |error| after the correction, over confirmed windows. */
  medianAfterMs: number;
}

/** About the p90 |error| of a correct envelope estimate (ADR-0003): below this is precision. */
export const WORSE_SLACK_MS = 250;

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

/** `verifyLock` at `trials` positions, the lock off from the truth by `lockErrorMs`. */
export function verifyBenchRow(
  film: FilmPlan,
  clip: ClipSpec,
  options: { windowSec: number; lockErrorMs: number; trials: number },
  verify: Partial<VerifyOptions> = {},
): VerifyBenchRow {
  const { windowSec, lockErrorMs, trials } = options;
  const results = verifyPositions(trials).map((truth) => {
    const activity = heardActivity(film, clip, truth, windowSec * 1000);
    const expected = truth + lockErrorMs;
    // minWindowMs 0: measure every window length (the default refuses < 30 s).
    const v = verifyLock(activity, film.cues, expected, { minWindowMs: 0, ...verify });
    return { truth, expected, v };
  });
  const after = results.flatMap((r) =>
    r.v.kind === "confirmed" ? [Math.abs(r.expected + r.v.offsetMs - r.truth)] : [],
  );
  const mismatches = results.flatMap((r) => (r.v.kind === "mismatch" ? [r] : []));
  const count = (kind: string) => results.filter((r) => r.v.kind === kind).length;
  return {
    clip: clip.id,
    windowSec,
    lockErrorMs,
    trials,
    confirmed: after.length,
    mismatch: mismatches.length,
    unsure: count("unsure"),
    wrongConfirms: after.filter((e) => e > WRONG_LOCK_MS).length,
    worseAfter: after.filter((e) => e > Math.abs(lockErrorMs) + WORSE_SLACK_MS).length,
    mismatchAtTruth: mismatches.filter(
      (r) => r.v.kind === "mismatch" && Math.abs(r.v.mediaStartMs - r.truth) <= WRONG_LOCK_MS,
    ).length,
    medianAfterMs: median(after),
  };
}

export interface PauseBenchRow {
  clip: string;
  /** Window length (ms) and where in it the film was paused (undefined: it kept playing). */
  windowMs: number;
  pauseAtMs: number | undefined;
  trials: number;
  detected: number;
  /** `silentSinceMs` later than the real pause (+ 300 ms of VAD smoothing/reverb): freezes late. */
  lateFreezes: number;
  /** Median of (pause − silentSinceMs): how early the clock freezes. */
  medianEarlyMs: number;
}

/** `pauseEvidence` at `trials` positions with the lock right, paused at `pauseAtMs`. */
export function pauseBenchRow(
  film: FilmPlan,
  clip: ClipSpec,
  options: { windowMs: number; pauseAtMs: number | undefined; trials: number },
  pause: Partial<PauseOptions> = {},
): PauseBenchRow {
  const { windowMs, pauseAtMs, trials } = options;
  const found = verifyPositions(trials).flatMap((truth) => {
    const activity = heardActivity(film, clip, truth, windowMs, pauseAtMs);
    const evidence = pauseEvidence(activity, film.cues, truth, pause);
    // null (no speech in the whole window) would keep an earlier freeze: count it as 0 here.
    return evidence.kind === "paused" ? [evidence.silentSinceMs ?? 0] : [];
  });
  const at = pauseAtMs ?? windowMs;
  return {
    clip: clip.id,
    windowMs,
    pauseAtMs,
    trials,
    detected: found.length,
    lateFreezes: found.filter((since) => since > at + 300).length,
    medianEarlyMs: median(found.map((since) => at - since)),
  };
}

/** Lock errors of the verify grid: right lock, drift within `maxDriftMs`, then seeks / wrong locks. */
export const VERIFY_LOCK_ERRORS_MS = [
  0, 400, -1_200, 2_500, 5_000, -20_000, 90_000, -180_000, 180_000, 600_000,
] as const;

/** ADR-0003 "Periodic verify" tables: 3 noise profiles × 10/20/30 s windows × lock errors. */
export function runVerifyBench(
  film: FilmPlan,
  trials = 40,
  verify: Partial<VerifyOptions> = {},
): VerifyBenchRow[] {
  return CLIPS.flatMap((clip) =>
    [10, 20, 30].flatMap((windowSec) =>
      VERIFY_LOCK_ERRORS_MS.map((lockErrorMs) =>
        verifyBenchRow(film, clip, { windowSec, lockErrorMs, trials }, verify),
      ),
    ),
  );
}

/** Pauses at 5, 10 and 15 s into a 20 s window, and no pause (false alarms). */
export function runPauseBench(film: FilmPlan, trials = 40): PauseBenchRow[] {
  return CLIPS.flatMap((clip) =>
    [undefined, 5_000, 10_000, 15_000].map((pauseAtMs) =>
      pauseBenchRow(film, clip, { windowMs: 20_000, pauseAtMs, trials }),
    ),
  );
}

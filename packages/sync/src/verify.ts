import type { Cue } from "@lumiglot/core";
import { ALIGN_LIMITS, envelopeCandidates } from "./align";

/**
 * Periodic re-check of a lock (docs/ARCHITECTURE.md "Sync design (M5)" step 4). The window of
 * heard speech activity is aligned only near where the current lock says it should be. A short
 * window alone cannot be trusted over a wide range (ADR-0003: ±30 s with 10 s windows gave wrong
 * locks past the gate), so the lock itself is the prior: a small offset is accepted only when
 * the best peak of the whole local context sits next to the expected position with a margin.
 */
export interface VerifyOptions {
  /** Frame step of the speech activity (the VAD `frameMs`). */
  frameMs: number;
  /** Largest offset from the expected position accepted as drift (and corrected). */
  maxDriftMs: number;
  /** Rivals are searched this far around the expected position. */
  contextMs: number;
  /**
   * Local margin (best minus best rival ≥ 2 s away) needed to confirm. High on purpose: with a
   * wrong lock, a chance peak landed within `maxDriftMs` of it in 2.5 % of 20–30 s checks at
   * margin 0.05 (benchmark in ADR-0003 "Periodic verify").
   */
  confirmMargin: number;
  /** Local margin needed to report a mismatch (only a hint: it never moves the lock alone). */
  mismatchMargin: number;
  /** Shorter windows are `unsure`: at 20 s, 2 of 285 confirmed drift checks (both
   * with lock error 0) were corrected the wrong way. */
  minWindowMs: number;
}

export const DEFAULT_VERIFY_OPTIONS: VerifyOptions = {
  frameMs: 20,
  maxDriftMs: 1_500,
  contextMs: 30_000,
  confirmMargin: 0.2,
  mismatchMargin: 0.05,
  minWindowMs: 30_000,
};

export type Verification =
  /** The lock holds; the film is `offsetMs` later than expected (negative: earlier). */
  | { kind: "confirmed"; offsetMs: number; score: number; margin: number }
  /**
   * The envelope prefers a position farther than `maxDriftMs` (seek, wrong lock). Not proof:
   * a short window can be wrong; confirm with ASR or a fresh `locate` before acting on it.
   */
  | { kind: "mismatch"; mediaStartMs: number; score: number; margin: number }
  /**
   * No evidence either way: window shorter than `minWindowMs` (`short`), silence (`silent`) or
   * no clear peak (`ambiguous`). Keep the lock.
   */
  | { kind: "unsure"; reason: "short" | "silent" | "ambiguous" };

/**
 * Checks `activity` (smoothed speech activity, first frame heard when the current lock says the
 * film was at `expectedStartMs`) against the cues near that position. Pure and cheap
 * (`2 × contextMs` of lags, a few ms on a desktop core).
 */
export function verifyLock(
  activity: Float32Array,
  cues: readonly Cue[],
  expectedStartMs: number,
  options: Partial<VerifyOptions> = {},
): Verification {
  const o = { ...DEFAULT_VERIFY_OPTIONS, ...options };
  if (!validOptions(o, expectedStartMs))
    throw new RangeError("verifyLock: options must be finite, maxDriftMs ≤ contextMs");
  if (activity.length * o.frameMs < o.minWindowMs) return { kind: "unsure", reason: "short" };
  const found = envelopeCandidates(activity, cues, {
    frameMs: o.frameMs,
    ...contextRange(cues, expectedStartMs, activity.length * o.frameMs, o.contextMs),
    count: 1,
    distanceMs: 0,
  });
  const best = found?.candidates[0];
  if (!found || !best) return { kind: "unsure", reason: "silent" };
  const offsetMs = best.mediaStartMs - expectedStartMs;
  const evidence = { score: best.score, margin: found.margin };
  const near = Math.abs(offsetMs) <= o.maxDriftMs;
  if (near && found.margin >= o.confirmMargin) return { kind: "confirmed", offsetMs, ...evidence };
  if (!near && found.margin >= o.mismatchMargin)
    return { kind: "mismatch", mediaStartMs: best.mediaStartMs, ...evidence };
  return { kind: "unsure", reason: "ambiguous" };
}

/**
 * `expected ± contextMs`, slid (not clipped) to stay within the film: near its start or end a
 * clipped range would lose the rivals on one side and inflate the margin. If `expectedStartMs`
 * is outside the film, the range may not contain it: the result is then mismatch or unsure.
 */
function contextRange(
  cues: readonly Cue[],
  expectedStartMs: number,
  windowMs: number,
  contextMs: number,
): { searchFromMs: number; searchToMs: number } {
  const lastEnd = cues.reduce((end, cue) => Math.max(end, cue.endMs), 0);
  const latestFrom = Math.max(0, lastEnd - windowMs - 2 * contextMs);
  const searchFromMs = Math.min(Math.max(0, expectedStartMs - contextMs), latestFrom);
  return { searchFromMs, searchToMs: searchFromMs + 2 * contextMs };
}

function validOptions(o: VerifyOptions, expectedStartMs: number): boolean {
  return (
    Number.isFinite(expectedStartMs) &&
    Number.isFinite(o.frameMs) &&
    o.frameMs >= ALIGN_LIMITS.minFrameMs &&
    Number.isFinite(o.minWindowMs) &&
    Number.isFinite(o.contextMs) &&
    Number.isFinite(o.maxDriftMs) &&
    Number.isFinite(o.confirmMargin) &&
    Number.isFinite(o.mismatchMargin) &&
    o.maxDriftMs >= 0 &&
    o.contextMs >= o.maxDriftMs
  );
}

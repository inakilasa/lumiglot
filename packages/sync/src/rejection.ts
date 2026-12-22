/**
 * "Identify again" (M7b-T5): the learner said the current lock is wrong. A new search must not
 * fall back to that same position on the evidence that already fooled it once, but it must not
 * shut it out either (the lock may have been right and the tap a mistake). Near the rejected
 * position a lock needs stronger evidence; anywhere else the normal ADR-0003/0004 rules apply.
 */

/** The position the learner rejected: film time `mediaTimeMs` at time `atMs`. */
export interface RejectedPosition {
  mediaTimeMs: number;
  /** On the engine's clock (`SyncPorts.clock`, default `performance.now`). */
  atMs: number;
  /**
   * false: the film seemed paused at the tap, so when it resumed is unknown and the rejected
   * position is anywhere from `mediaTimeMs` (still paused) to its full projection. Default true.
   */
  playing?: boolean;
}

export interface RejectionRule {
  /**
   * How close (ms) a candidate must be to the rejected position, projected to the same moment,
   * to count as "the same position". Must cover lock imprecision (`WRONG_LOCK_MS` = 500 ms) and
   * the projection error (mic start-up latency, ~0.1–1 s), but stay below "a few seconds" so a
   * truth that close is judged by the normal rules: 2 s.
   */
  radiusMs: number;
  /**
   * Envelope margin needed to lock near the rejected position. Bench (M5-T3a): the wrongest
   * envelope locks ever seen passed with margins 0.07 and 0.108; 0.2 leaves ~2× headroom and
   * ~30 % of correct locks still clear it at once (synthetic grid, 120 locks: 35 ≥ 0.2), the
   * rest go on to the sliding windows or ASR.
   */
  minMargin: number;
}

export const DEFAULT_REJECTION_RULE: RejectionRule = { radiusMs: 2_000, minMargin: 0.2 };

/** Near the rejected position: is this film time (at `heardMs` into the new search) suspect? */
export type NearRejected = (mediaEndMs: number, heardMs: number) => boolean;

/**
 * The film kept playing since the tap: when the new search has heard `heardMs`, the rejected
 * position is at `mediaTimeMs + (startedAtMs − atMs) + heardMs`. `startedAtMs` is when the
 * search started listening, on the same clock as `atMs`. Paused at the tap (`playing: false`):
 * anywhere between `mediaTimeMs` and that projection.
 */
export function nearRejected(
  rejected: RejectedPosition,
  startedAtMs: number,
  radiusMs = DEFAULT_REJECTION_RULE.radiusMs,
): NearRejected {
  if (!(Number.isFinite(radiusMs) && radiusMs >= 0))
    throw new RangeError("rejection: radiusMs must be a finite number ≥ 0");
  const base = rejected.mediaTimeMs + Math.max(0, startedAtMs - rejected.atMs);
  const earliest = (heardMs: number) =>
    rejected.playing === false ? rejected.mediaTimeMs : base + heardMs;
  return (mediaEndMs, heardMs) =>
    mediaEndMs >= earliest(heardMs) - radiusMs && mediaEndMs <= base + heardMs + radiusMs;
}

/** Envelope margin a candidate needs: the policy's, or the stronger one near the rejection. */
export function requiredMargin(near: boolean, policyMargin: number, rule = DEFAULT_REJECTION_RULE) {
  return near ? Math.max(policyMargin, rule.minMargin) : policyMargin;
}

/**
 * ASR score that locks from one window. Near the rejection a single window never does: two
 * windows must agree (`corroborate` with an unreachable strong score).
 */
export function requiredAsrScore(near: boolean, strongScore: number): number {
  return near ? Number.POSITIVE_INFINITY : strongScore;
}

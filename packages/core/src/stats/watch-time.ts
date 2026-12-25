// Honest minutes: only real wall time between two ticks while the film clock runs counts.
/** A step longer than this (a sleeping or frozen page) is cut down: it must not add hours. */
export const MAX_STEP_MS = 30_000;

/** Wall time to add between two ticks. Backwards or equal clocks add nothing. */
export function stepMs(previousMs: number, nowMs: number): number {
  const elapsed = nowMs - previousMs;
  return Number.isFinite(elapsed) && elapsed > 0 ? Math.min(elapsed, MAX_STEP_MS) : 0;
}

/** Time counted but not written yet, for one local day. */
export interface Pending {
  day: string;
  ms: number;
}

/** Adds a step to the day it happened on; a new day starts a new pending total. */
export function accumulate(
  pending: Pending | null,
  day: string,
  ms: number,
): { pending: Pending; closed: Pending | null } {
  if (pending === null || pending.day === day)
    return { pending: { day, ms: (pending?.ms ?? 0) + ms }, closed: null };
  return { pending: { day, ms }, closed: pending };
}

/** Whole seconds to write now and what stays pending (no second is lost or counted twice). */
export function drain(pending: Pending): { seconds: number; rest: Pending } {
  const seconds = Math.floor(pending.ms / 1000);
  return { seconds, rest: { day: pending.day, ms: pending.ms - seconds * 1000 } };
}

import type { Cue } from "@lumiglot/core";
import type { Verification } from "./verify";

/**
 * Pure decisions of the follow loop (M5-T4b). A wrong correction is worse than none, so an
 * offset moves the clock only when it is larger than the envelope's own precision and two
 * independent re-checks (no shared audio) agree on it.
 */
export interface AgreementOptions {
  deadBandMs: number;
  agreeMs: number;
}

export interface Agreement {
  /** Shift the clock by this much now (mean of the two agreeing offsets). */
  applyMs?: number;
  /** Offset waiting for the next re-check to agree. */
  pending?: number;
  /** The re-check put the lock within the dead-band: nothing to correct. */
  settled: boolean;
}

export function agreeOffset(
  pending: number | undefined,
  verification: Verification,
  o: AgreementOptions,
): Agreement {
  // Unsure (silence, short, ambiguous) is no evidence: a pending offset waits for the next one.
  if (verification.kind === "unsure")
    return { ...(pending !== undefined && { pending }), settled: false };
  // A mismatch says the lock may be far off: an earlier small offset no longer means anything.
  if (verification.kind === "mismatch") return { settled: false };
  const offset = verification.offsetMs;
  if (Math.abs(offset) <= o.deadBandMs) return { settled: true };
  if (pending !== undefined && Math.abs(offset - pending) <= o.agreeMs)
    return { applyMs: (offset + pending) / 2, settled: false };
  return { pending: offset, settled: false };
}

/**
 * Start (frame index) of the first run of at least `minRunFrames` frames at or above
 * `threshold`, or undefined. Linear.
 */
export function speechOnset(
  activity: Float32Array,
  threshold: number,
  minRunFrames: number,
): number | undefined {
  const minRun = Math.max(1, Math.floor(minRunFrames));
  let run = 0;
  for (let i = 0; i < activity.length; i++) {
    run = (activity[i] ?? 0) >= threshold ? run + 1 : 0;
    if (run >= minRun) return i + 1 - run;
  }
  return undefined;
}

/**
 * Film time when speech is heard again after a pause frozen at `frozenMs` (the end of the last
 * speech heard). If a line still had more than `toleranceMs` to go there, the pause cut it and
 * the speech goes on from `frozenMs` (a line ending within the tolerance was just finished:
 * cue timings are loose). Otherwise nothing was heard after `frozenMs` while the cues expected speech,
 * so the film stopped before the next line: the first speech after the resume is most likely
 * that line's start. Falls back to `frozenMs` when no line starts within `maxGapMs`. A later
 * re-check corrects either guess.
 */
export function resumeMediaMs(
  cues: readonly Cue[],
  frozenMs: number,
  o: { maxGapMs: number; toleranceMs: number },
): number {
  let next = Number.POSITIVE_INFINITY;
  for (const cue of cues) {
    if (cue.startMs <= frozenMs && frozenMs < cue.endMs - o.toleranceMs) return frozenMs;
    if (cue.startMs > frozenMs && cue.startMs < next) next = cue.startMs;
  }
  return next - frozenMs <= o.maxGapMs ? next : frozenMs;
}

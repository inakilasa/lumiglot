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

/** Where a mismatch put the film: `mediaMs` when `heardMs` of audio had been heard. */
export interface Suspect {
  mediaMs: number;
  heardMs: number;
  /** Re-checks it has waited through without evidence (unsure). */
  age: number;
}

/** Mismatches with no confirm or jump between before the position is reported `lost`. */
export const LOST_AFTER_MISMATCHES = 3;

/** An unsure re-check keeps a suspect this many times; then it is stale (the film moved on). */
export const SUSPECT_MAX_AGE = 1;

/**
 * Clock shift that moves the lock to a suspect (M5-T4c), or undefined. One envelope check never
 * moves the clock: the suspect came from an earlier window's mismatch, and this window (no
 * shared audio) must point there too. Its check around the lock must be a mismatch at the
 * suspect with the full confirm margin, and its narrow check around the suspect must confirm
 * (bench: two weak mismatches once agreed on a chance peak when the truth was 2 min away).
 * `lockStartMs` and `suspectStartMs` are the window start according to each.
 */
export function relocation(
  lockCheck: Verification,
  suspectCheck: Verification | undefined,
  lockStartMs: number,
  suspectStartMs: number,
  o: { maxDriftMs: number; confirmMargin: number },
): number | undefined {
  if (lockCheck.kind !== "mismatch" || suspectCheck?.kind !== "confirmed") return undefined;
  if (lockCheck.margin < o.confirmMargin || Math.abs(suspectCheck.offsetMs) > o.maxDriftMs)
    return undefined;
  const targetMs = suspectStartMs + suspectCheck.offsetMs;
  if (Math.abs(lockCheck.mediaStartMs - targetMs) > o.maxDriftMs) return undefined;
  const offsetMs = targetMs - lockStartMs;
  // Within the drift band it is drift: the two-agreeing rule handles it, not a jump.
  return Math.abs(offsetMs) > o.maxDriftMs ? offsetMs : undefined;
}

/**
 * The suspect after a re-check of the lock that did not move the clock: a mismatch names a new
 * one (film time at `heardMs`), a confirm clears it, an unsure keeps it while it is fresh.
 */
export function nextSuspect(
  suspect: Suspect | undefined,
  lockCheck: Verification,
  windowMs: number,
  heardMs: number,
): Suspect | undefined {
  if (lockCheck.kind === "mismatch")
    return { mediaMs: lockCheck.mediaStartMs + windowMs, heardMs, age: 0 };
  if (lockCheck.kind === "confirmed" || !suspect || suspect.age >= SUSPECT_MAX_AGE)
    return undefined;
  return { ...suspect, age: suspect.age + 1 };
}

/**
 * Whether pause checks may run after a re-check: a narrow confirm (within `maxDriftMs`) gives
 * trust; a mismatch or an ambiguous check withdraws it (an undetected seek leaves the cues
 * expecting speech at the wrong moments, and a "pause" would freeze the clock farther off).
 */
export function trustAfter(trusted: boolean, v: Verification, maxDriftMs: number): boolean {
  if (v.kind === "mismatch" || (v.kind === "unsure" && v.reason === "ambiguous")) return false;
  if (v.kind === "confirmed" && Math.abs(v.offsetMs) <= maxDriftMs) return true;
  return trusted;
}

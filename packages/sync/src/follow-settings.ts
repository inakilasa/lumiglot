import { DEFAULT_FOLLOW_OPTIONS, type FollowOptions, MAX_CHECK_EVERY_MS } from "./follow-types";
import { pauseEvidence } from "./pause";
import { DEFAULT_VAD_OPTIONS } from "./vad";
import { DEFAULT_VERIFY_OPTIONS, type VerifyOptions, verifyLock } from "./verify";

export const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;
/** While paused, look for speech this often (ms of audio). */
export const ONSET_STEP_MS = 500;
/** Longest stretch scanned for the resume at once (older silence was already scanned). */
export const ONSET_SCAN_MS = 10_000;
/** Speech needed to call it a resume (longer than a pause check's run: effects are short). */
export const RESUME_SPEECH_MS = 500;
/** No line within this of the freeze point: resume at the freeze point itself. */
export const RESUME_MAX_GAP_MS = 30_000;

/** Wide re-checks search ±(this + 30 s): beyond a minute it is a fresh `locate`, not a re-check. */
const MAX_RESUME_DRIFT_MS = 60_000;

export type FollowSettings = Required<
  Omit<FollowOptions, "signal" | "verify" | "pause" | "onEvent" | "lock" | "language">
> &
  Pick<FollowOptions, "lock" | "verify" | "pause" | "onEvent" | "language">;

/** ASR windows accepted: shorter hold too few words, longer cost too much on a phone. */
const ASR_WINDOW_RANGE_MS = [2_000, 15_000] as const;

/** A search wider than ±1 h is a fresh `locate` of the whole film, not a narrowed one. */
const MAX_RELOCATE_RANGE_MS = 3_600_000;
/** A search needs 30 s of audio to lock at all (ADR-0003 lock policy); 10 min caps a typo. */
const RELOCATE_BUDGET_RANGE_MS = [30_000, 600_000] as const;

/** Defaults filled in and checked; throws `RangeError` on nonsense. */
export function followSettings(options: FollowOptions): FollowSettings {
  const o = { ...DEFAULT_FOLLOW_OPTIONS, ...options };
  const finite = [
    o.lock.mediaTimeMs,
    o.lock.atMs,
    o.checkEveryMs,
    o.windowMs,
    o.deadBandMs,
    o.agreeMs,
    o.resumeDriftMs,
    o.pauseCheckEveryMs,
    o.pauseWindowMs,
    o.warmupMs,
    o.asrWindowMs,
    o.relocateRangeMs,
    o.relocateBudgetMs,
  ].every(Number.isFinite);
  const valid =
    finite &&
    o.windowMs >= 10_000 &&
    o.windowMs <= 120_000 &&
    o.checkEveryMs >= o.windowMs &&
    o.checkEveryMs <= MAX_CHECK_EVERY_MS &&
    o.deadBandMs >= 0 &&
    o.agreeMs >= 0 &&
    o.resumeDriftMs >= 0 &&
    o.resumeDriftMs <= MAX_RESUME_DRIFT_MS &&
    o.pauseCheckEveryMs >= 1_000 &&
    o.pauseCheckEveryMs <= o.pauseWindowMs && // windows overlap: no audio escapes the last-speech tracking
    o.pauseWindowMs >= 2_000 &&
    o.pauseWindowMs <= 120_000 &&
    o.warmupMs >= 0 &&
    o.asrWindowMs >= ASR_WINDOW_RANGE_MS[0] &&
    o.asrWindowMs <= ASR_WINDOW_RANGE_MS[1] &&
    o.relocateRangeMs >= 0 &&
    o.relocateRangeMs <= MAX_RELOCATE_RANGE_MS &&
    o.relocateBudgetMs >= RELOCATE_BUDGET_RANGE_MS[0] &&
    o.relocateBudgetMs <= RELOCATE_BUDGET_RANGE_MS[1];
  const verify = { ...DEFAULT_VERIFY_OPTIONS, ...o.verify };
  // A dead-band wider than the drift band would never let a correction through.
  if (!valid || o.windowMs < verify.minWindowMs || o.deadBandMs > verify.maxDriftMs)
    throw new RangeError("SyncEngine.follow: invalid options (see FollowOptions)");
  // Throws now (RangeError) rather than mid-stream on bad verify / pause options.
  verifyLock(new Float32Array(0), [], 0, verifySettings(o, false));
  verifyLock(new Float32Array(0), [], 0, verifySettings(o, true));
  pauseEvidence(new Float32Array(0), [], 0, { ...o.pause, frameMs: FRAME_MS });
  return o;
}

/**
 * Re-check options; `wide` right after a resume (its position is a guess). At a `rate` below 1
 * the window is shorter in film time, but the heard window is the evidence: not "short".
 */
export function verifySettings(o: FollowSettings, wide: boolean, rate = 1): VerifyOptions {
  const verify = { ...DEFAULT_VERIFY_OPTIONS, ...o.verify, frameMs: FRAME_MS };
  const base = { ...verify, minWindowMs: verify.minWindowMs * Math.min(1, rate) };
  if (!wide) return base;
  const maxDriftMs = Math.max(base.maxDriftMs, o.resumeDriftMs);
  return { ...base, maxDriftMs, contextMs: Math.max(base.contextMs, maxDriftMs + 30_000) };
}

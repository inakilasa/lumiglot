import type { EnvelopeCandidate, EnvelopeCandidates } from "./align";

/**
 * When to trust a blind envelope lock (ADR-0003 rule 4, revised in M5-T3a): listen 30 s,
 * accept on `margin ≥ minMargin`; otherwise listen 45 s; from then on slide a 45 s window
 * every 10 s and ask ASR to choose between distant peaks while still ambiguous. These are the
 * `DEFAULT_LOCK_POLICY` values (options are for tests/benchmarks): keep the first step ≥ 30 s,
 * across repeated checkpoints a wrong 20 s peak passed the gate (margin 0.11, ADR-0003).
 */
export interface LockPolicyOptions {
  /** Checkpoints (ms of audio heard) while the window still grows, ascending. */
  listenStepsMs: readonly number[];
  /** After the last step: re-check this often on the last `listenStepsMs.at(-1)` ms. */
  slideStepMs: number;
  /** Envelope margin from which a lock is accepted without ASR. */
  minMargin: number;
  /** Peaks handed to ASR, and how far apart they must be (text cannot split near starts). */
  maxCandidates: number;
  candidateDistanceMs: number;
}

export const DEFAULT_LOCK_POLICY: LockPolicyOptions = {
  listenStepsMs: [30_000, 45_000],
  slideStepMs: 10_000,
  minMargin: 0.05,
  maxCandidates: 4,
  candidateDistanceMs: 15_000,
};

export type LockDecision =
  /** Envelope is confident: the window started at `mediaStartMs`. */
  | { kind: "lock"; mediaStartMs: number; score: number; margin: number }
  /** Not enough evidence yet (too short, silent, or ambiguous but still growing). */
  | { kind: "listen"; nextCheckMs: number }
  /** Ambiguous at full length: ASR should pick one of these window starts (best first). */
  | { kind: "confirm"; candidates: EnvelopeCandidate[]; margin: number; nextCheckMs: number };

function maxWindowMs(o: LockPolicyOptions): number {
  return o.listenStepsMs[o.listenStepsMs.length - 1] ?? 0;
}

function validPolicy(o: LockPolicyOptions): boolean {
  const steps = o.listenStepsMs;
  return (
    steps.length > 0 &&
    steps.every((s, i) => Number.isFinite(s) && s > 0 && (i === 0 || s > (steps[i - 1] ?? 0))) &&
    Number.isFinite(o.slideStepMs) &&
    o.slideStepMs > 0
  );
}

function resolve(options: Partial<LockPolicyOptions>): LockPolicyOptions {
  const o = { ...DEFAULT_LOCK_POLICY, ...options };
  if (!validPolicy(o))
    throw new RangeError("lock policy: listenStepsMs must ascend (> 0), slideStepMs > 0");
  return o;
}

/** Next time (ms of audio heard) at which a decision is worth trying again. */
export function nextCheckpointMs(
  heardMs: number,
  options: Partial<LockPolicyOptions> = {},
): number {
  const o = resolve(options);
  if (!(Number.isFinite(heardMs) && heardMs >= 0))
    throw new RangeError("lock policy: heardMs must be a finite number ≥ 0");
  const step = o.listenStepsMs.find((s) => s > heardMs);
  if (step !== undefined) return step;
  const last = maxWindowMs(o);
  return last + (Math.floor((heardMs - last) / o.slideStepMs) + 1) * o.slideStepMs;
}

/**
 * Which trailing part of what was heard to align: all of it while growing, then the last
 * full-size window (so a silent opening or a scene change slides out). In ms.
 */
export function alignWindowMs(heardMs: number, options: Partial<LockPolicyOptions> = {}): number {
  return Math.max(0, Math.min(heardMs, maxWindowMs(resolve(options))));
}

/**
 * Pure decision after aligning the trailing `alignWindowMs(heardMs)` of audio. `found` is
 * `envelopeCandidates(…, { count: maxCandidates, distanceMs: candidateDistanceMs })`, or
 * undefined when the aligner gave up (silence, no cues): then keep listening. `marginFor`
 * raises the margin a best peak needs (near a rejected position, M7b-T5); below it the peak
 * is treated as ambiguous (listen, then ASR).
 */
export function decideLock(
  heardMs: number,
  found: EnvelopeCandidates | undefined,
  options: Partial<LockPolicyOptions> = {},
  marginFor: (mediaStartMs: number, policyMargin: number) => number = (_, m) => m,
): LockDecision {
  const o = resolve(options);
  const nextCheckMs = nextCheckpointMs(heardMs, o);
  const best = found?.candidates[0];
  if (!found || !best || heardMs < (o.listenStepsMs[0] ?? 0))
    return { kind: "listen", nextCheckMs };
  if (found.margin >= marginFor(best.mediaStartMs, o.minMargin))
    return {
      kind: "lock",
      mediaStartMs: best.mediaStartMs,
      score: best.score,
      margin: found.margin,
    };
  if (heardMs < maxWindowMs(o)) return { kind: "listen", nextCheckMs };
  return {
    kind: "confirm",
    candidates: found.candidates.slice(0, Math.max(1, o.maxCandidates)),
    margin: found.margin,
    nextCheckMs,
  };
}

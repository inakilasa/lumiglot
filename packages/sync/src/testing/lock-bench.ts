import { envelopeCandidates } from "../align";
import { PEAK_PERSISTENCE_MS } from "../asr-confirm";
import {
  alignWindowMs,
  DEFAULT_LOCK_POLICY,
  decideLock,
  type LockDecision,
  type LockPolicyOptions,
  nextCheckpointMs,
} from "../lock-policy";
import { DEFAULT_VAD_OPTIONS, detectSpeech, smoothActivity } from "../vad";
import { WRONG_LOCK_MS } from "./bench";
import { CLIP_RATE, CLIPS, type ClipSpec, FILM_DURATION_MS, renderClip } from "./clips";
import type { FilmPlan } from "./film";

const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;

export interface LockTrial {
  /** What the policy said first that was not "listen" ("none": still listening at the end). */
  outcome: "lock" | "confirm" | "none";
  /** Audio heard (ms) when it said it. */
  atMs: number;
  /** lock: signed error (ms) of the window start. */
  errorMs?: number;
  /** Envelope margin of the decision. */
  margin?: number;
  /** confirm: index of the candidate within `WRONG_LOCK_MS` of the truth, -1 if none. */
  truthRank?: number;
}

/** Plays the lock policy on one recording from `mediaStartMs`, searching the whole film. */
export function lockTrial(
  film: FilmPlan,
  base: ClipSpec,
  mediaStartMs: number,
  maxHeardMs: number,
  policy: Partial<LockPolicyOptions> = {},
): LockTrial {
  const o = { ...DEFAULT_LOCK_POLICY, ...policy };
  const audio = renderClip(film, { ...base, mediaStartMs, durationMs: maxHeardMs });
  const raw = detectSpeech(audio, CLIP_RATE); // causal: a prefix equals the VAD of a prefix
  let previous: { heardMs: number; endMs: number } | undefined;
  for (let heardMs = nextCheckpointMs(0, o); heardMs <= maxHeardMs; ) {
    const windowMs = alignWindowMs(heardMs, o);
    const fromMs = heardMs - windowMs;
    const activity = smoothActivity(raw.slice(fromMs / FRAME_MS, heardMs / FRAME_MS));
    const found = envelopeCandidates(activity, film.cues, {
      searchFromMs: 0,
      searchToMs: FILM_DURATION_MS - windowMs,
      count: o.maxCandidates,
      distanceMs: o.candidateDistanceMs,
    });
    const best = found?.candidates[0];
    const endMs = best ? best.mediaStartMs + windowMs : undefined;
    const persisted =
      previous !== undefined &&
      endMs !== undefined &&
      Math.abs(previous.endMs + heardMs - previous.heardMs - endMs) <= PEAK_PERSISTENCE_MS;
    previous = endMs === undefined ? undefined : { heardMs, endMs };
    const decision = decideLock(heardMs, found, o, undefined, persisted);
    const trial = toTrial(decision, heardMs, mediaStartMs + fromMs);
    if (trial) return trial;
    if (decision.kind === "listen") heardMs = decision.nextCheckMs;
  }
  return { outcome: "none", atMs: maxHeardMs };
}

function toTrial(decision: LockDecision, atMs: number, truthMs: number): LockTrial | undefined {
  if (decision.kind === "lock")
    return {
      outcome: "lock",
      atMs,
      errorMs: decision.mediaStartMs - truthMs,
      margin: decision.margin,
    };
  if (decision.kind === "confirm") {
    const near = (start: number) => Math.abs(start - truthMs) <= WRONG_LOCK_MS;
    const truthRank = decision.candidates.findIndex((c) => near(c.mediaStartMs));
    return { outcome: "confirm", atMs, truthRank, margin: decision.margin };
  }
  return undefined;
}

export interface LockBenchRow {
  clip: string;
  trials: number;
  envelopeLocks: number;
  /** Envelope locks off by more than `WRONG_LOCK_MS`: must stay 0. */
  wrongLocks: number;
  /** Over envelope locks: median audio needed and median |error|. */
  medianLockAtMs: number;
  medianAbsErrorMs: number;
  /** Sent to ASR, and how many of those had the truth among the candidates / as the first. */
  confirms: number;
  truthInCandidates: number;
  truthFirst: number;
  /** Still listening at the end (silence, no decision). */
  undecided: number;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

export interface LockBenchOptions {
  trials: number;
  /** Position grid: `firstMs + k × stepMs` (the spike used 60 000 + k × 337 123). */
  firstMs: number;
  stepMs: number;
  maxHeardMs: number;
  policy: Partial<LockPolicyOptions>;
}

const BENCH_DEFAULTS: LockBenchOptions = {
  trials: 20,
  firstMs: 60_000,
  stepMs: 337_123,
  maxHeardMs: 65_000,
  policy: {},
};

/** One noise profile at `trials` film positions. */
export function lockBenchRow(
  film: FilmPlan,
  base: ClipSpec,
  options: Partial<LockBenchOptions> = {},
): LockBenchRow {
  const o = { ...BENCH_DEFAULTS, ...options };
  const results = Array.from({ length: o.trials }, (_, k) =>
    lockTrial(film, base, o.firstMs + k * o.stepMs, o.maxHeardMs, o.policy),
  );
  const locks = results.filter((r) => r.outcome === "lock");
  const confirms = results.filter((r) => r.outcome === "confirm");
  return {
    clip: base.id,
    trials: o.trials,
    envelopeLocks: locks.length,
    wrongLocks: locks.filter((r) => Math.abs(r.errorMs ?? 0) > WRONG_LOCK_MS).length,
    medianLockAtMs: median(locks.map((r) => r.atMs)),
    medianAbsErrorMs: median(locks.map((r) => Math.abs(r.errorMs ?? 0))),
    confirms: confirms.length,
    truthInCandidates: confirms.filter((r) => (r.truthRank ?? -1) >= 0).length,
    truthFirst: confirms.filter((r) => r.truthRank === 0).length,
    undecided: results.filter((r) => r.outcome === "none").length,
  };
}

/** Both position grids of ADR-0003 (M5-T3a), plus every window forced to ASR (recall). */
export function runLockBench(film: FilmPlan): (LockBenchRow & { grid: string })[] {
  const grids: [string, Partial<LockBenchOptions>][] = [
    ["spike 20", {}],
    ["dense 40", { trials: 40, firstMs: 45_000, stepMs: 171_377 }],
    ["forced ASR 40", { trials: 40, firstMs: 45_000, stepMs: 171_377, policy: { minMargin: 2 } }],
  ];
  return grids.flatMap(([grid, options]) =>
    CLIPS.map((clip) => ({ grid, ...lockBenchRow(film, clip, options) })),
  );
}

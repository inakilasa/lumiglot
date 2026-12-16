import type { Cue } from "@lumiglot/core";
import { bestPeak, correlateAtLags, topPeaks } from "./correlate";
import { cueActivity, downsample } from "./cue-activity";

export interface EnvelopeAlignOptions {
  /** Frame step of the speech activity passed in (the VAD `frameMs`). */
  frameMs: number;
  /** Media-time range where the recording may start. */
  searchFromMs: number;
  searchToMs: number;
  /** Coarse pass works on frames grouped by this factor, then refines at full resolution. */
  coarseFactor: number;
  /** Peaks closer than this to the best one do not count as rivals for `margin`. */
  rivalExclusionMs: number;
  /** Below this share of speech frames (activity >= 0.5) there is nothing to align: give up. */
  minSpeechShare: number;
}

export interface EnvelopeAlignment {
  /** Media time (ms) of the first activity frame. */
  mediaStartMs: number;
  /** Pearson correlation at the chosen offset (-1..1). */
  score: number;
  /**
   * Coarse-pass best score minus the best rival offset's coarse score (rivals ≥
   * `rivalExclusionMs` away). Low margin = ambiguous, ask ASR to confirm. Thresholds in
   * ADR-0003 are calibrated on this coarse value.
   */
  margin: number;
}

const DEFAULTS: Omit<EnvelopeAlignOptions, "searchFromMs" | "searchToMs"> = {
  frameMs: 20,
  coarseFactor: 5,
  rivalExclusionMs: 2000,
  minSpeechShare: 0.1,
};

/** Largest search range and recording accepted (bounds CPU and memory on a phone). */
export const ALIGN_LIMITS = { maxSearchMs: 6 * 3_600_000, maxActivityMs: 120_000, minFrameMs: 5 };

function validInput(activity: Float32Array, o: EnvelopeAlignOptions): boolean {
  const range = o.searchToMs - o.searchFromMs;
  return (
    Number.isFinite(range) &&
    Number.isFinite(o.coarseFactor) &&
    Number.isFinite(o.rivalExclusionMs) &&
    range >= 0 &&
    range <= ALIGN_LIMITS.maxSearchMs &&
    o.frameMs >= ALIGN_LIMITS.minFrameMs &&
    activity.length * o.frameMs <= ALIGN_LIMITS.maxActivityMs
  );
}

function speechShare(activity: Float32Array): number {
  let speech = 0;
  for (const v of activity) if (v >= 0.5) speech++;
  return speech / (activity.length || 1);
}

interface CoarsePass {
  coarse: Float32Array;
  track: Float32Array;
  factor: number;
  /** Coarse index of the best offset (`bestPeak`). */
  best: number;
  /** Best coarse score minus the best rival's (rivals ≥ `rivalExclusionMs` away). */
  margin: number;
}

/** Validates, builds the cue envelope and scores every coarse offset; undefined = give up. */
function coarsePass(
  activity: Float32Array,
  cues: readonly Cue[],
  o: EnvelopeAlignOptions,
): CoarsePass | undefined {
  if (!validInput(activity, o)) return undefined;
  const durationMs = activity.length * o.frameMs;
  const track = cueActivity(cues, o.searchFromMs, o.searchToMs + durationMs, o.frameMs);
  if (track.length < activity.length || speechShare(activity) < o.minSpeechShare) return undefined;
  const factor = Math.max(1, Math.round(o.coarseFactor));
  const coarse = correlateAtLags(downsample(activity, factor), downsample(track, factor));
  const peak = bestPeak(coarse, Math.round(o.rivalExclusionMs / (o.frameMs * factor)));
  if (peak.index < 0 || peak.score <= 0) return undefined;
  return { coarse, track, factor, best: peak.index, margin: peak.score - peak.runnerUp };
}

/** Refines a coarse peak: ±2 coarse steps at `frameMs` (the coarse peak can be one step off,
 * plus one step of slack for blurred envelopes). */
function refine(
  activity: Float32Array,
  pass: CoarsePass,
  coarseIndex: number,
  o: EnvelopeAlignOptions,
): EnvelopeCandidate {
  const centre = coarseIndex * pass.factor;
  const from = centre - 2 * pass.factor;
  const to = centre + 2 * pass.factor;
  // Only the track span these lags read: avoids prefix sums over the whole 2 h film per peak.
  const base = Math.max(0, from);
  const span = pass.track.subarray(base, to + activity.length);
  const fine = correlateAtLags(activity, span, from - base, to - base);
  const refined = bestPeak(fine, fine.length);
  return {
    mediaStartMs: o.searchFromMs + (from + refined.index) * o.frameMs,
    score: refined.score,
    coarseScore: pass.coarse[coarseIndex] ?? 0,
  };
}

function withDefaults(options: AlignInput): EnvelopeAlignOptions {
  return { ...DEFAULTS, ...options };
}

type AlignInput = Pick<EnvelopeAlignOptions, "searchFromMs" | "searchToMs"> &
  Partial<EnvelopeAlignOptions>;

/**
 * Finds where a recording (as per-frame speech activity) sits in a subtitle track by
 * correlating it with the cue envelope (the ffsubsync / alass idea). Coarse-to-fine:
 * all offsets at `frameMs × coarseFactor`, then the best one refined at `frameMs`.
 * Returns undefined when the input is out of `ALIGN_LIMITS` or the range is inverted, when the
 * recording is mostly silence, or when the cue range has no timing structure.
 */
export function alignEnvelope(
  activity: Float32Array,
  cues: readonly Cue[],
  options: AlignInput,
): EnvelopeAlignment | undefined {
  const o = withDefaults(options);
  const pass = coarsePass(activity, cues, o);
  if (!pass) return undefined;
  const { mediaStartMs, score } = refine(activity, pass, pass.best, o);
  return { mediaStartMs, score, margin: pass.margin };
}

export interface EnvelopeCandidate {
  /** Media time (ms) of the first activity frame, refined at `frameMs`. */
  mediaStartMs: number;
  /** Refined Pearson correlation. */
  score: number;
  /** Coarse-pass correlation (what `margin` and the ranking use). */
  coarseScore: number;
}

export interface EnvelopeCandidates {
  /** Best first; the first one is what `alignEnvelope` returns. Never empty. */
  candidates: EnvelopeCandidate[];
  /** Same as `EnvelopeAlignment.margin` (rival exclusion `rivalExclusionMs`, not `distanceMs`). */
  margin: number;
}

/** Upper bound on `count` (bounds the refine work per call). */
export const MAX_ENVELOPE_CANDIDATES = 20;

/**
 * The best `count` (≤ `MAX_ENVELOPE_CANDIDATES`) distinct envelope peaks for ASR to choose
 * between (ADR-0004: text separates distant starts, not near ones). The first is
 * `alignEnvelope`'s answer; the others are local maxima of the coarse pass more than
 * `distanceMs` (measured on coarse peaks, before the ±200 ms refine) from every better one.
 * Same give-up cases as `alignEnvelope`.
 */
export function envelopeCandidates(
  activity: Float32Array,
  cues: readonly Cue[],
  options: AlignInput & { count: number; distanceMs: number },
): EnvelopeCandidates | undefined {
  const o = withDefaults(options);
  if (!(options.count >= 1 && options.distanceMs >= 0)) return undefined;
  const pass = coarsePass(activity, cues, o);
  if (!pass) return undefined;
  const distance = Math.round(options.distanceMs / (o.frameMs * pass.factor));
  const count = Math.min(Math.floor(options.count), MAX_ENVELOPE_CANDIDATES);
  const peaks = topPeaks(pass.coarse, count, distance, pass.best);
  return { candidates: peaks.map((i) => refine(activity, pass, i, o)), margin: pass.margin };
}

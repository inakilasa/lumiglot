import type { Cue } from "@lumiglot/core";
import { bestPeak, correlateAtLags } from "./correlate";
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
  /** `score` minus the best rival offset's score: low margin = ambiguous, ask ASR to confirm. */
  margin: number;
}

const DEFAULTS: Omit<EnvelopeAlignOptions, "searchFromMs" | "searchToMs"> = {
  frameMs: 20,
  coarseFactor: 5,
  rivalExclusionMs: 2000,
  minSpeechShare: 0.1,
};

function speechShare(activity: Float32Array): number {
  let speech = 0;
  for (const v of activity) if (v >= 0.5) speech++;
  return speech / (activity.length || 1);
}

/**
 * Finds where a recording (as per-frame speech activity) sits in a subtitle track by
 * correlating it with the cue envelope (the ffsubsync / alass idea). Coarse-to-fine:
 * all offsets at `frameMs × coarseFactor`, then ±2 coarse steps at `frameMs`.
 * Returns undefined when the recording (mostly silence) or the cue range has no timing structure.
 */
export function alignEnvelope(
  activity: Float32Array,
  cues: readonly Cue[],
  options: Pick<EnvelopeAlignOptions, "searchFromMs" | "searchToMs"> &
    Partial<EnvelopeAlignOptions>,
): EnvelopeAlignment | undefined {
  const o: EnvelopeAlignOptions = { ...DEFAULTS, ...options };
  const durationMs = activity.length * o.frameMs;
  const track = cueActivity(cues, o.searchFromMs, o.searchToMs + durationMs, o.frameMs);
  if (track.length < activity.length || speechShare(activity) < o.minSpeechShare) return undefined;
  const factor = Math.max(1, Math.round(o.coarseFactor));
  const coarse = correlateAtLags(downsample(activity, factor), downsample(track, factor));
  const coarseStep = o.frameMs * factor;
  const peak = bestPeak(coarse, Math.round(o.rivalExclusionMs / coarseStep));
  if (peak.index < 0 || peak.score <= 0) return undefined;
  const centre = peak.index * factor;
  const fine = correlateAtLags(activity, track, centre - 2 * factor, centre + 2 * factor);
  const refined = bestPeak(fine, fine.length);
  const lag = centre - 2 * factor + refined.index;
  return {
    mediaStartMs: o.searchFromMs + lag * o.frameMs,
    score: refined.score,
    margin: peak.score - peak.runnerUp,
  };
}

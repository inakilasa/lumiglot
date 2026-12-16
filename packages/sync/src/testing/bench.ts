import type { Cue } from "@lumiglot/core";
import { alignEnvelope } from "../align";
import { detectSpeech, smoothActivity } from "../vad";
import { CLIP_RATE, CLIPS, type ClipSpec, FILM_DURATION_MS, renderClip } from "./clips";
import type { FilmPlan } from "./film";

/** Error (ms) above which a result counts as a wrong lock, not as imprecision. */
export const WRONG_LOCK_MS = 500;
/** Speech pauses shorter than ~2 × this many frames are bridged before aligning. */
export const SMOOTH_RADIUS_FRAMES = 5;

export interface LocateResult {
  /** Signed error (ms): estimate − truth. Undefined when the aligner gave up. */
  errorMs: number | undefined;
  score: number;
  margin: number;
  /** VAD + smoothing + alignment time (ms) on this machine. */
  computeMs: number;
}

/** Runs the spike pipeline on mono 16 kHz audio, searching `[searchFromMs, searchToMs]`. */
export function locate(
  audio: Float32Array,
  cues: readonly Cue[],
  truthMs: number,
  search: { searchFromMs: number; searchToMs: number },
): LocateResult {
  const started = performance.now();
  const activity = smoothActivity(detectSpeech(audio, CLIP_RATE), SMOOTH_RADIUS_FRAMES);
  const found = alignEnvelope(activity, cues, search);
  return {
    errorMs: found ? found.mediaStartMs - truthMs : undefined,
    score: found?.score ?? 0,
    margin: found?.margin ?? 0,
    computeMs: performance.now() - started,
  };
}

export interface BenchRow {
  clip: string;
  windowSec: number;
  /** "film": blind search over the whole 2 h track; "local": ±30 s around a known position. */
  search: "film" | "local";
  trials: number;
  /** Windows the aligner refused (too little speech, e.g. a silent scene). */
  abstained: number;
  wrongLocks: number;
  /** Over correct locks: median and 90th percentile of |error| (ms). */
  medianAbsErrorMs: number;
  p90AbsErrorMs: number;
  /** Wrong locks that a `margin >= minMargin` gate would still have accepted. */
  wrongAccepted: number;
  /** Correct locks rejected by that gate (they would go to ASR confirmation). */
  correctRejected: number;
  meanComputeMs: number;
}

const percentile = (sorted: readonly number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? Number.NaN;

function searchRange(spec: ClipSpec, mode: BenchRow["search"]) {
  if (mode === "film") return { searchFromMs: 0, searchToMs: FILM_DURATION_MS - spec.durationMs };
  return { searchFromMs: spec.mediaStartMs - 30_000, searchToMs: spec.mediaStartMs + 30_000 };
}

/** One condition (clip noise profile × window × search mode) at `trials` film positions. */
export function benchCondition(
  film: FilmPlan,
  base: ClipSpec,
  options: { windowSec: number; search: BenchRow["search"]; trials: number; minMargin: number },
): BenchRow {
  const results = Array.from({ length: options.trials }, (_, k) => {
    const spec = {
      ...base,
      mediaStartMs: 60_000 + k * 337_123,
      durationMs: options.windowSec * 1000,
    };
    return locate(
      renderClip(film, spec),
      film.cues,
      spec.mediaStartMs,
      searchRange(spec, options.search),
    );
  });
  const isWrong = (r: LocateResult) =>
    r.errorMs !== undefined && Math.abs(r.errorMs) > WRONG_LOCK_MS;
  const isCorrect = (r: LocateResult) => r.errorMs !== undefined && !isWrong(r);
  const errors = results.filter(isCorrect).map((r) => Math.abs(r.errorMs ?? 0));
  errors.sort((a, b) => a - b);
  const accepted = (r: LocateResult) => r.margin >= options.minMargin;
  return {
    clip: base.id,
    windowSec: options.windowSec,
    search: options.search,
    trials: options.trials,
    abstained: results.filter((r) => r.errorMs === undefined).length,
    wrongLocks: results.filter(isWrong).length,
    medianAbsErrorMs: percentile(errors, 0.5),
    p90AbsErrorMs: percentile(errors, 0.9),
    wrongAccepted: results.filter((r) => isWrong(r) && accepted(r)).length,
    correctRejected: results.filter((r) => isCorrect(r) && !accepted(r)).length,
    meanComputeMs: results.reduce((sum, r) => sum + r.computeMs, 0) / options.trials,
  };
}

/** The full spike grid: 3 noise profiles × windows × search modes. */
export function runBench(film: FilmPlan, trials = 20, minMargin = 0.05): BenchRow[] {
  const rows: BenchRow[] = [];
  for (const clip of CLIPS)
    for (const search of ["film", "local"] as const)
      for (const windowSec of search === "film" ? [10, 20, 30] : [5, 10])
        rows.push(benchCondition(film, clip, { windowSec, search, trials, minMargin }));
  return rows;
}

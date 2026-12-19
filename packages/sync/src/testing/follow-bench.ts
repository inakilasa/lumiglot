import type { FollowEvent } from "../follow-types";
import { CLIPS, type ClipSpec } from "./clips";
import type { FilmWords } from "./follow-asr-fakes";
import {
  driftTimeline,
  followTimeline,
  PAL_SPEEDUP,
  pausePoints,
  pauseTimeline,
  type Segment,
  seekTimeline,
  worseCorrections,
  worseUnpauses,
} from "./follow-trials";
import { verifyPositions } from "./verify-bench";

// ADR-0003 "Follow loop" benchmark (M5-T4b, mismatches M5-T4c, rate drift M5-T4d, search on
// `lost` M5-T4f): SyncEngine.follow on the synthetic film.

export interface FollowBenchRow {
  clip: string;
  /** `lock ±N`: playing 130 s from a lock N ms off; `pause mid-line|gap`: a 30 s pause. */
  scenario: string;
  trials: number;
  corrections: number;
  relocations: number;
  /** `rate` events (M5-T4d). */
  rateChanges: number;
  /** Corrections, relocations and rate changes that left the clock farther from the truth: must stay 0. */
  worse: number;
  pausesDetected: number;
  /** Transcriptions (M5-T4e), relocations they decided, pauses they undid (and how many of those were farther than the resume guess). */
  asrCalls: number;
  asrRelocations: number;
  unpauses: number;
  worseUnpauses: number;
  /** Searches on `lost` (M5-T4f), the relocations they made, and those that made it worse. */
  searches: number;
  locateRelocations: number;
  worseLocate: number;
  /** |clock − truth| at the end: median, p90, and how many ended worse than no follow loop. */
  medianEndMs: number;
  p90EndMs: number;
  worseThanBaseline: number;
}

const quantile = (values: number[], q: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))] ??
  Number.NaN;

type Run = { segments: Segment[]; lockErrorMs: number; baselineMs: number };

async function benchRow(
  clip: ClipSpec,
  scenario: string,
  runs: Run[],
  words: FilmWords | undefined,
): Promise<FollowBenchRow> {
  const row = {
    corrections: 0,
    relocations: 0,
    rateChanges: 0,
    worse: 0,
    pausesDetected: 0,
    asrCalls: 0,
    asrRelocations: 0,
    unpauses: 0,
    worseUnpauses: 0,
    searches: 0,
    locateRelocations: 0,
    worseLocate: 0,
    worseThanBaseline: 0,
  };
  const ends: number[] = [];
  for (const run of runs) {
    const trial = await followTimeline(clip, run.segments, run.lockErrorMs, {}, words);
    row.corrections += trial.end.corrections;
    row.relocations += trial.end.relocations;
    row.rateChanges += trial.end.rateChanges;
    row.asrCalls += trial.end.asrCalls;
    row.asrRelocations += trial.events.filter(
      (e) => e.kind === "relocated" && e.via === "asr",
    ).length;
    row.unpauses += trial.end.unpauses;
    row.searches += trial.end.searches;
    const byLocate = (e: FollowEvent) => e.kind === "relocated" && e.via === "locate";
    row.locateRelocations += trial.events.filter(byLocate).length;
    row.worseLocate += worseCorrections(trial, run.segments, byLocate);
    row.worseUnpauses += worseUnpauses(trial, run.segments);
    row.worse += worseCorrections(trial, run.segments);
    if (trial.end.pauses > 0) row.pausesDetected++;
    ends.push(Math.abs(trial.errorMs));
    // No follow loop: the lock error stays, a pause adds its length.
    if (Math.abs(trial.errorMs) > run.baselineMs + 250) row.worseThanBaseline++;
  }
  return {
    clip: clip.id,
    scenario,
    trials: runs.length,
    ...row,
    medianEndMs: quantile(ends, 0.5),
    p90EndMs: quantile(ends, 0.9),
  };
}

export const FOLLOW_LOCK_ERRORS_MS = [0, 150, 400, -800, 1_200, 5_000, -20_000, 180_000] as const;
/** Seeks while following (lock right): within the ±30 s context, and beyond it. */
export const FOLLOW_SEEKS_MS = [15_000, -25_000, 120_000] as const;

/**
 * Search rows (M5-T4f): 300 s from a lock this far off (within the ±5 min search, and beyond
 * it: a search must then keep the clock), and a seek of +2 min with 250 s playing after it.
 * Positions 5 min into the grid, so that a lock 4 min early is still inside the film.
 */
export const SEARCH_LOCK_ERRORS_MS = [180_000, -240_000, 480_000] as const;
export const SEARCH_SEEK_MS = 120_000;

async function searchRows(
  clip: ClipSpec,
  trials: number,
  words: FilmWords | undefined,
): Promise<FollowBenchRow[]> {
  const rows: FollowBenchRow[] = [];
  const positions = verifyPositions(trials).map((p) => p + 300_000);
  for (const lockErrorMs of SEARCH_LOCK_ERRORS_MS) {
    const runs = positions.map((startMs) => ({
      segments: [{ play: startMs, ms: 300_000 }],
      lockErrorMs,
      baselineMs: Math.abs(lockErrorMs),
    }));
    rows.push(await benchRow(clip, `search: lock ${lockErrorMs}`, runs, words));
  }
  const seeks = positions.map((startMs) => ({
    segments: [
      { play: startMs, ms: 70_000 },
      { play: startMs + 70_000 + SEARCH_SEEK_MS, ms: 250_000 },
    ],
    lockErrorMs: 0,
    baselineMs: SEARCH_SEEK_MS,
  }));
  rows.push(await benchRow(clip, `search: seek ${SEARCH_SEEK_MS}`, seeks, words));
  return rows;
}

/** Film rates (film ms per heard ms): 23.976 fps subtitles on a 25 fps copy, and the reverse. */
export const FOLLOW_RATES = [PAL_SPEEDUP, 1 / PAL_SPEEDUP] as const;

/** Rate rows: 250 s playing at a film rate from a right lock; then the same with a 30 s pause. */
async function rateRows(
  clip: ClipSpec,
  trials: number,
  words: FilmWords | undefined,
): Promise<FollowBenchRow[]> {
  const rows: FollowBenchRow[] = [];
  for (const rate of FOLLOW_RATES) {
    const label = `${rate > 1 ? "+" : ""}${((rate - 1) * 100).toFixed(1)} %`;
    const runs = verifyPositions(trials).map((startMs) => ({
      segments: driftTimeline(startMs, rate),
      lockErrorMs: 0,
      baselineMs: Math.abs(rate - 1) * 250_000,
    }));
    rows.push(await benchRow(clip, `rate ${label}`, runs, words));
    const paused = pausePoints(trials).gap.map((atMs) => ({
      segments: driftTimeline(atMs - 100_000, rate, 30_000),
      lockErrorMs: 0,
      baselineMs: Math.abs(rate - 1) * 250_000 + 30_000,
    }));
    rows.push(await benchRow(clip, `rate ${label} + pause`, paused, words));
  }
  return rows;
}

/**
 * Lock-error rows (130 s playing), seek rows (70 s + 100 s), then pause rows (30 s pause), `trials` positions each.
 * With `words`, a fake transcriber hears them (M5-T4e, `FOLLOW_TRANSCRIBERS`).
 */
export async function runFollowBench(trials = 10, words?: FilmWords): Promise<FollowBenchRow[]> {
  const rows: FollowBenchRow[] = [];
  const points = pausePoints(trials);
  for (const clip of CLIPS) {
    for (const lockErrorMs of FOLLOW_LOCK_ERRORS_MS) {
      const runs = verifyPositions(trials).map((startMs) => ({
        segments: [{ play: startMs, ms: 130_000 }],
        lockErrorMs,
        baselineMs: Math.abs(lockErrorMs),
      }));
      rows.push(await benchRow(clip, `lock ${lockErrorMs}`, runs, words));
    }
    for (const jumpMs of FOLLOW_SEEKS_MS) {
      const runs = verifyPositions(trials).map((startMs) => ({
        segments: seekTimeline(startMs, jumpMs),
        lockErrorMs: 0,
        baselineMs: Math.abs(jumpMs),
      }));
      rows.push(await benchRow(clip, `seek ${jumpMs}`, runs, words));
    }
    for (const [name, at] of Object.entries(points)) {
      const runs = at.map((p) => ({
        segments: pauseTimeline(p),
        lockErrorMs: 0,
        baselineMs: 30_000,
      }));
      rows.push(await benchRow(clip, `pause ${name}`, runs, words));
    }
    rows.push(...(await rateRows(clip, trials, words)));
    rows.push(...(await searchRows(clip, trials, words)));
  }
  return rows;
}

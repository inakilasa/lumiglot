import { CLIPS, type ClipSpec } from "./clips";
import {
  followTimeline,
  pausePoints,
  pauseTimeline,
  type Segment,
  seekTimeline,
  worseCorrections,
} from "./follow-trials";
import { verifyPositions } from "./verify-bench";

// ADR-0003 "Follow loop" benchmark (M5-T4b, mismatches M5-T4c): SyncEngine.follow on the synthetic film.

export interface FollowBenchRow {
  clip: string;
  /** `lock ±N`: playing 130 s from a lock N ms off; `pause mid-line|gap`: a 30 s pause. */
  scenario: string;
  trials: number;
  corrections: number;
  relocations: number;
  /** Corrections and relocations that left the clock farther from the truth: must stay 0. */
  worse: number;
  pausesDetected: number;
  /** |clock − truth| at the end: median, p90, and how many ended worse than no follow loop. */
  medianEndMs: number;
  p90EndMs: number;
  worseThanBaseline: number;
}

const quantile = (values: number[], q: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))] ??
  Number.NaN;

async function benchRow(
  clip: ClipSpec,
  scenario: string,
  runs: { segments: Segment[]; lockErrorMs: number; baselineMs: number }[],
): Promise<FollowBenchRow> {
  const row = { corrections: 0, relocations: 0, worse: 0, pausesDetected: 0, worseThanBaseline: 0 };
  const ends: number[] = [];
  for (const run of runs) {
    const trial = await followTimeline(clip, run.segments, run.lockErrorMs);
    row.corrections += trial.end.corrections;
    row.relocations += trial.end.relocations;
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

/** Lock-error rows (130 s playing), seek rows (70 s + 100 s), then pause rows (30 s pause), `trials` positions each. */
export async function runFollowBench(trials = 10): Promise<FollowBenchRow[]> {
  const rows: FollowBenchRow[] = [];
  const points = pausePoints(trials);
  for (const clip of CLIPS) {
    for (const lockErrorMs of FOLLOW_LOCK_ERRORS_MS) {
      const runs = verifyPositions(trials).map((startMs) => ({
        segments: [{ play: startMs, ms: 130_000 }],
        lockErrorMs,
        baselineMs: Math.abs(lockErrorMs),
      }));
      rows.push(await benchRow(clip, `lock ${lockErrorMs}`, runs));
    }
    for (const jumpMs of FOLLOW_SEEKS_MS) {
      const runs = verifyPositions(trials).map((startMs) => ({
        segments: seekTimeline(startMs, jumpMs),
        lockErrorMs: 0,
        baselineMs: Math.abs(jumpMs),
      }));
      rows.push(await benchRow(clip, `seek ${jumpMs}`, runs));
    }
    for (const [name, at] of Object.entries(points)) {
      const runs = at.map((p) => ({
        segments: pauseTimeline(p),
        lockErrorMs: 0,
        baselineMs: 30_000,
      }));
      rows.push(await benchRow(clip, `pause ${name}`, runs));
    }
  }
  return rows;
}

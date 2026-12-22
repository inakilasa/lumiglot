import type { LocateResult } from "../engine-types";
import { WRONG_LOCK_MS } from "./bench";
import type { ClipSpec } from "./clips";
import { film, lockError, positions, runTrial } from "./engine-trials";
import { perfectAnswer } from "./fakes";

/** Where the learner's rejected position sits relative to the truth (ms); null: no rejection. */
export const REJECTION_CASES: readonly [string, number | null][] = [
  ["no rejection", null],
  ["rejected = truth", 0],
  ["rejected = truth + 5 s", 5_000],
  ["rejected = truth − 20 min", -1_200_000],
];

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

/** One clip × one rejection case over `count` positions, 120 s heard, with or without ASR. */
export async function rejectionBenchRow(
  clip: ClipSpec,
  [name, offsetMs]: readonly [string, number | null],
  withAsr: boolean,
  count = 40,
) {
  const results: { result: LocateResult; startMs: number }[] = [];
  for (const startMs of positions(count)) {
    const rejected =
      offsetMs === null
        ? {}
        : { rejected: { mediaTimeMs: startMs + offsetMs, atMs: performance.now() } };
    const trial = { clip, startMs, durationMs: 120_000 };
    const { result } = await runTrial(
      trial,
      withAsr ? perfectAnswer(film) : undefined,
      {},
      rejected,
    );
    results.push({ result, startMs });
  }
  const locks = results.filter((r) => r.result.kind === "locked");
  return {
    clip: clip.id,
    rejection: name,
    asr: withAsr ? "perfect" : "none",
    locks: locks.length,
    wrong: locks.filter((r) => Math.abs(lockError(r.result, r.startMs)) > WRONG_LOCK_MS).length,
    medianHeardMs: median(locks.map((r) => r.result.heardMs)),
    maxHeardMs: Math.max(...locks.map((r) => r.result.heardMs)),
    undecided: results.length - locks.length,
  };
}

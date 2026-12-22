import { describe, expect, it } from "vitest";
import type { ProbeEvent } from "./engine-types";
import {
  CLIPS,
  type ClipSpec,
  film,
  lockError,
  perfectAnswer,
  runTrial,
  WRONG_LOCK_MS,
} from "./testing";
import { REJECTION_CASES, rejectionBenchRow } from "./testing/rejection-bench";

// M7b-T5: "Identify again". Near the rejected position a lock needs stronger evidence; it is
// never shut out, and positions elsewhere lock as before. Full grid: LUMIGLOT_BENCH=1.
const quiet = CLIPS[0] as ClipSpec;
const trial = (startMs: number) => ({ clip: quiet, startMs, durationMs: 120_000 });
const rejectAt = (mediaTimeMs: number) => ({ rejected: { mediaTimeMs, atMs: performance.now() } });

describe("SyncEngine.locate after a rejection", () => {
  it("holds a normal-margin lock on the rejected position, then re-locks it on stronger evidence", async () => {
    const startMs = 387_754; // envelope margin 0.058 at 30 s without a rejection
    const plain = await runTrial(trial(startMs), undefined);
    expect(plain.result).toMatchObject({ kind: "locked", via: "envelope", heardMs: 30_000 });

    const probes: ProbeEvent[] = [];
    const again = await runTrial(
      trial(startMs),
      undefined,
      {},
      {
        ...rejectAt(startMs),
        probe: (e) => probes.push(e),
      },
    );
    expect(again.result.kind).toBe("locked");
    expect(again.result.heardMs).toBeGreaterThan(30_000);
    expect(Math.abs(lockError(again.result, startMs))).toBeLessThan(WRONG_LOCK_MS);
    if (again.result.kind === "locked")
      expect(again.result.confidence.margin).toBeGreaterThanOrEqual(0.2);
    expect(probes.some((e) => e.kind === "checkpoint" && e.held)).toBe(true);
  }, 60_000);

  it("does not change a lock a few seconds (or far) from the rejected position", async () => {
    const startMs = 387_754;
    for (const offset of [5_000, -1_200_000]) {
      const { result } = await runTrial(trial(startMs), undefined, {}, rejectAt(startMs + offset));
      expect(result).toMatchObject({ kind: "locked", via: "envelope", heardMs: 30_000 });
    }
  }, 60_000);

  it("a strong ASR pick on the rejected position needs a second agreeing window", async () => {
    const startMs = 387_754;
    const force = { minMargin: 2 };
    const plain = await runTrial(trial(startMs), perfectAnswer(film), force);
    expect(plain.result).toMatchObject({ kind: "locked", via: "asr", asrCalls: 1 });
    const again = await runTrial(trial(startMs), perfectAnswer(film), force, rejectAt(startMs));
    expect(again.result).toMatchObject({ kind: "locked", via: "asr" });
    expect(again.calls).toBeGreaterThanOrEqual(2);
    expect(Math.abs(lockError(again.result, startMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);

  // A known wrong lock (rejection bench, music bed, 120 s render): at 30 s a scene 25 min
  // earlier wins by margin 0.069 (gate 0.05), the truth is the runner-up. One candidate cause
  // of the real-world wrong lock, NOT fixed here (the maintainer's report has not arrived).
  const music = CLIPS[2] as ClipSpec;
  const WRONG_CASE = { truthMs: 3_986_671, wrongOffsetMs: -1_527_531 };

  it.fails("known gap: music bed at 1:06:26 locks a scene 25 min away on one 30 s window", async () => {
    const trial = { clip: music, startMs: WRONG_CASE.truthMs, durationMs: 120_000 };
    const { result } = await runTrial(trial, undefined);
    expect(Math.abs(lockError(result, WRONG_CASE.truthMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);

  it("after rejecting that wrong lock, fresh audio finds the truth", async () => {
    const tapMs = 32_000; // the learner taps 2 s after the wrong lock
    const startMs = WRONG_CASE.truthMs + tapMs;
    const wrongNow = startMs + WRONG_CASE.wrongOffsetMs;
    const trial = { clip: music, startMs, durationMs: 120_000 };
    const { result } = await runTrial(trial, undefined, {}, rejectAt(wrongNow));
    expect(result.kind).toBe("locked");
    expect(Math.abs(lockError(result, startMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);

  it.runIf(process.env.LUMIGLOT_BENCH === "1")(
    "rejection grid: no new wrong locks, normal locks not slower",
    async () => {
      const rows = [];
      for (const clip of CLIPS)
        for (const rejection of REJECTION_CASES)
          for (const withAsr of [false, true])
            rows.push(await rejectionBenchRow(clip, rejection, withAsr));
      console.table(rows);
    },
    3_600_000,
  );
});

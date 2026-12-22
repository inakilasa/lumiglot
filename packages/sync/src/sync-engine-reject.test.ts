import { describe, expect, it } from "vitest";
import type { ProbeEvent } from "./engine-types";
import {
  CLIPS,
  type ClipSpec,
  FORCE_ASR,
  lockError,
  perfectAnswer,
  runTrial,
  WRONG_LOCK_MS,
  wordy,
} from "./testing";
import { REJECTION_CASES, rejectionBenchRow } from "./testing/rejection-bench";

// M7b-T5: "Identify again". Near the rejected position a lock needs stronger evidence; it is
// never shut out, and positions elsewhere lock as before. Full grid: LUMIGLOT_BENCH=1.
const quiet = CLIPS[0] as ClipSpec;
const trial = (startMs: number) => ({ clip: quiet, startMs, durationMs: 120_000 });
const rejectAt = (mediaTimeMs: number) => ({ rejected: { mediaTimeMs, atMs: performance.now() } });

describe("SyncEngine.locate after a rejection", () => {
  it("holds a normal-margin lock on the rejected position, then re-locks it on stronger evidence", async () => {
    const startMs = 1_587_393; // persistent envelope margin 0.069 at 30 s without a rejection
    const plain = await runTrial(trial(startMs), undefined);
    expect(plain.result).toMatchObject({ kind: "locked", via: "envelope", heardMs: 30_000 });
    if (plain.result.kind === "locked") expect(plain.result.confidence.margin).toBeLessThan(0.2);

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
    const startMs = 1_587_393;
    for (const offset of [5_000, -1_200_000]) {
      const { result } = await runTrial(trial(startMs), undefined, {}, rejectAt(startMs + offset));
      expect(result).toMatchObject({ kind: "locked", via: "envelope", heardMs: 30_000 });
    }
  }, 60_000);

  it("a text lock on the rejected position needs a third agreeing window", async () => {
    const startMs = 216_377; // two windows of words lock here without a rejection
    const words = perfectAnswer(wordy);
    const plain = await runTrial(trial(startMs), words, FORCE_ASR, {}, wordy.cues);
    expect(plain.result).toMatchObject({ kind: "locked", via: "asr", asrCalls: 2 });
    const again = await runTrial(trial(startMs), words, FORCE_ASR, rejectAt(startMs), wordy.cues);
    expect(again.result).toMatchObject({ kind: "locked", via: "asr" });
    expect(again.calls).toBeGreaterThanOrEqual(3);
    expect(Math.abs(lockError(again.result, startMs))).toBeLessThan(WRONG_LOCK_MS);
  }, 60_000);

  // A known wrong lock (rejection bench, music bed, 120 s render): at 30 s a scene 25 min
  // earlier wins by margin 0.069 (gate 0.05), the truth is the runner-up. Fixed in M7b-T6: that
  // peak was not the best one 5 s earlier, and a new best peak needs margin 0.2 (ADR-0006).
  const music = CLIPS[2] as ClipSpec;
  const WRONG_CASE = { truthMs: 3_986_671, wrongOffsetMs: -1_527_531 };

  it("music bed at 1:06:26 no longer locks a scene 25 min away on one 30 s window", async () => {
    const trial = { clip: music, startMs: WRONG_CASE.truthMs, durationMs: 120_000 };
    for (const answer of [undefined, () => ""]) {
      const { result } = await runTrial(trial, answer);
      expect(Math.abs(lockError(result, WRONG_CASE.truthMs))).toBeLessThan(WRONG_LOCK_MS);
    }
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

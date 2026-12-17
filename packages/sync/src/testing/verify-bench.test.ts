import { describe, expect, it } from "vitest";
import { CLIPS, syntheticFilm } from "./clips";
import { pauseBenchRow, runPauseBench, runVerifyBench, verifyBenchRow } from "./verify-bench";

// M5-T4a: periodic verify + pause evidence on synthetic clips. Full grid: LUMIGLOT_BENCH=1.
const film = syntheticFilm();
const clips = CLIPS.map((clip) => [clip.id, clip] as const);

describe("verifyLock on synthetic clips (30 s windows)", () => {
  it.each(clips)(
    "%s: a right or drifted lock is confirmed and never corrected the wrong way",
    (_, clip) => {
      for (const lockErrorMs of [0, 400, -1_200]) {
        const row = verifyBenchRow(film, clip, { windowSec: 30, lockErrorMs, trials: 6 });
        expect(row.wrongConfirms).toBe(0);
        expect(row.worseAfter).toBe(0);
        expect(row.mismatch).toBe(0);
        expect(row.confirmed).toBeGreaterThanOrEqual(4);
      }
    },
    60_000,
  );

  it.each(clips)(
    "%s: a far-off lock is never confirmed; a seek within the context is flagged at the truth",
    (_, clip) => {
      for (const lockErrorMs of [5_000, -20_000, -180_000]) {
        const row = verifyBenchRow(film, clip, { windowSec: 30, lockErrorMs, trials: 6 });
        expect(row.confirmed).toBe(0);
        expect(row.wrongConfirms).toBe(0);
        if (lockErrorMs !== -180_000) expect(row.mismatchAtTruth).toBe(6);
      }
    },
    60_000,
  );
});

describe("pauseEvidence on synthetic clips (20 s windows)", () => {
  it.each(clips)(
    "%s: no false pause while playing; a pause freezes the clock at or before it",
    (_, clip) => {
      const playing = pauseBenchRow(film, clip, {
        windowMs: 20_000,
        pauseAtMs: undefined,
        trials: 8,
      });
      expect(playing.detected).toBe(0);
      const paused = pauseBenchRow(film, clip, { windowMs: 20_000, pauseAtMs: 5_000, trials: 8 });
      expect(paused.detected).toBeGreaterThanOrEqual(4);
      expect(paused.lateFreezes).toBe(0);
    },
    60_000,
  );
});

describe.runIf(process.env.LUMIGLOT_BENCH === "1")("full grids", () => {
  it("verify", () => console.table(runVerifyBench(film)), 900_000);
  it("pause", () => console.table(runPauseBench(film)), 900_000);
  it("no false pause over 200 positions", () => {
    for (const clip of CLIPS) {
      const row = pauseBenchRow(film, clip, {
        windowMs: 20_000,
        pauseAtMs: undefined,
        trials: 200,
      });
      console.log(clip.id, row);
      expect(row.detected).toBe(0);
    }
  }, 900_000);
});

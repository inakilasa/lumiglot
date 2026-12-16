import { describe, expect, it } from "vitest";
import { CLIPS, syntheticFilm } from "./clips";
import { lockBenchRow, runLockBench } from "./lock-bench";

// M5-T3a: the lock policy (ADR-0003 rule 4) on synthetic clips. Full grid: LUMIGLOT_BENCH=1.
const film = syntheticFilm();

describe("lock policy on synthetic clips (whole 2 h film searched)", () => {
  it.each(CLIPS.map((clip) => [clip.id, clip] as const))(
    "%s: no wrong envelope lock, about 0.1 s error",
    (_, clip) => {
      const row = lockBenchRow(film, clip, { trials: 6 });
      expect(row.wrongLocks).toBe(0);
      expect(row.envelopeLocks).toBeGreaterThan(0);
      expect(row.medianAbsErrorMs).toBeLessThan(250);
    },
    60_000,
  );

  it.each(CLIPS.map((clip) => [clip.id, clip] as const))(
    "%s: when every 45 s window goes to ASR, the true start is among the candidates",
    (_, clip) => {
      const row = lockBenchRow(film, clip, {
        trials: 4,
        maxHeardMs: 45_000,
        policy: { minMargin: 2 },
      });
      expect(row.envelopeLocks).toBe(0);
      expect(row.confirms).toBe(4);
      expect(row.truthInCandidates).toBe(4);
    },
    60_000,
  );

  it.runIf(process.env.LUMIGLOT_BENCH === "1")(
    "full lock-policy grid",
    () => {
      console.table(runLockBench(film));
    },
    600_000,
  );
});

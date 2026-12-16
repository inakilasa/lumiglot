import { describe, expect, it } from "vitest";
import { benchCondition, runBench } from "./bench";
import { CLIPS, syntheticFilm } from "./clips";

// M5-T1 spike acceptance on synthetic clips (see docs/adr/0003-*). Full grid: LUMIGLOT_BENCH=1.
const film = syntheticFilm();

describe("VAD + envelope alignment on synthetic clips", () => {
  it.each(CLIPS.map((clip) => [clip.id, clip] as const))(
    "%s: 30 s of audio locks onto the right place in a 2 h film",
    (_, clip) => {
      const row = benchCondition(film, clip, {
        windowSec: 30,
        search: "film",
        trials: 6,
        minMargin: 0.05,
      });
      expect(row.wrongLocks).toBe(0);
      expect(row.medianAbsErrorMs).toBeLessThan(200);
    },
    30_000,
  );

  it.runIf(process.env.LUMIGLOT_BENCH === "1")(
    "full benchmark grid",
    () => {
      console.table(runBench(film));
    },
    600_000,
  );
});

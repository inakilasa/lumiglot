import { describe, expect, it } from "vitest";
import { ActivityRun } from "./activity-run";
import { nextCheckpointMs } from "./lock-policy";
import { fitTwoLocks, searchTabOffset } from "./tab-offset";
import { CLIP_RATE, CLIPS, syntheticFilm } from "./testing/clips";
import { setLevel } from "./testing/room";
import { renderSpeech } from "./testing/speech";
import {
  TAB_OFFSET_TRUTHS,
  type TabOffsetTrial,
  tabOffsetGrid,
  tabOffsetTrial,
  wrongFileLocks,
} from "./testing/tab-offset-bench";
import { detectSpeech } from "./vad";

const BENCH = process.env.LUMIGLOT_BENCH === "1";

function summary(trials: TabOffsetTrial[]) {
  const locked = trials.filter((t) => t.errorMs !== undefined);
  const errors = locked.map((t) => Math.abs(t.errorMs ?? 0)).sort((a, b) => a - b);
  const times = trials.flatMap((t) => t.searchMs).sort((a, b) => a - b);
  const lockAt = locked.map((t) => t.lockedAtMs ?? 0).sort((a, b) => a - b);
  const pick = (xs: number[], q: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * q))];
  return {
    trials: trials.length,
    locked: locked.length,
    wrong: locked.filter((t) => Math.abs(t.errorMs ?? 0) > 500).length,
    wrongScale: locked.filter((t) => t.wrongScale).length,
    medianErrMs: pick(errors, 0.5),
    p90ErrMs: pick(errors, 0.9),
    maxLaterErrMs: Math.max(0, ...locked.map((t) => Math.abs(t.laterErrorMs ?? 0))),
    medianLockAtS: (pick(lockAt, 0.5) ?? 0) / 1000,
    medianSearchMs: Math.round(pick(times, 0.5) ?? 0),
    maxSearchMs: Math.round(times.at(-1) ?? 0),
  };
}

describe("searchTabOffset (simulated tab audio)", () => {
  it("finds a plain offset and a PAL speed-up, never locks wrong", () => {
    const trials = tabOffsetGrid(1).map(([spec, at, truth]) => tabOffsetTrial(spec, at, truth));
    const s = summary(trials);
    expect(s.wrong).toBe(0);
    expect(s.locked).toBeGreaterThanOrEqual(trials.length - 2);
  }, 120_000);

  it("never locks a file of another film or of another part of this one", () => {
    const locked = tabOffsetGrid(1)
      .filter(([, , truth]) => truth === TAB_OFFSET_TRUTHS[0])
      .map(([spec, at]) => wrongFileLocks(spec, at));
    expect(locked.filter((l) => l.otherFilm || l.otherPart)).toEqual([]);
  }, 120_000);

  it.runIf(BENCH)(
    "bench: 5 positions × 4 file timings × 3 profiles",
    () => {
      for (const spec of CLIPS) {
        for (const truth of TAB_OFFSET_TRUTHS) {
          const trials = tabOffsetGrid(5)
            .filter(([s, , t]) => s === spec && t === truth)
            .map(([s, at, t]) => tabOffsetTrial(s, at, t));
          console.log(
            `| ${spec.id} | ${truth.scale.toFixed(4)} | ${truth.offsetMs} | ${Object.values(summary(trials)).join(" | ")} |`,
          );
        }
      }
    },
    900_000,
  );

  it("listens from the video's start with an early file (the match starts before the file's 0)", () => {
    // A 90 s file of our own synthetic film whose lines are 3 s early; the user presses "listen" as
    // the video starts (0.8 s in). The window then begins 3 s before the file's first moment.
    const film = syntheticFilm();
    const from = 1_200_000;
    const clipMs = 90_000;
    const cues = film.cues
      .filter((c) => c.startMs >= from && c.endMs <= from + clipMs)
      .map((c) => ({ ...c, startMs: c.startMs - from - 3_000, endMs: c.endMs - from - 3_000 }))
      .filter((c) => c.startMs >= 0);
    const speech = renderSpeech(film.speech, CLIP_RATE, from, (clipMs * CLIP_RATE) / 1000);
    const frames = detectSpeech(setLevel(speech, -20), CLIP_RATE);
    const run = new ActivityRun();
    let previous: Parameters<typeof searchTabOffset>[2];
    let next = nextCheckpointMs(0);
    let lock: { offsetMs: number } | undefined;
    for (let i = 0; i < frames.length && !lock; i++) {
      run.push(800 + i * 20, frames[i] ?? 0);
      if ((i + 1) * 20 < next) continue;
      const found = searchTabOffset(
        { startMs: run.startMs, activity: run.activity() },
        cues,
        previous,
      );
      previous = found.peak;
      if (found.decision.kind === "lock") lock = found.decision.map;
      else next = found.decision.nextCheckMs;
    }
    expect(Math.abs((lock?.offsetMs ?? Number.NaN) - 3_800)).toBeLessThan(300);
  });

  it("refuses silence and keeps listening", () => {
    const run = new ActivityRun();
    for (let i = 0; i < 2_000; i++) run.push(100_000 + i * 20, 0);
    const cues = [{ id: "1", startMs: 100_000, endMs: 101_000, text: "Hi" }];
    const { decision } = searchTabOffset(
      { startMs: run.startMs, activity: run.activity() },
      cues,
      undefined,
    );
    expect(decision.kind).toBe("listen");
  });
});

describe("fitTwoLocks", () => {
  it("finds the PAL ratio from two locks 20 min apart, even 150 ms off", () => {
    const scale = 25 / 23.976;
    const at = (fileMs: number, errMs: number) => ({
      fileMs,
      videoMs: fileMs * scale + 900 + errMs,
    });
    const map = fitTwoLocks(at(600_000, 120), at(1_800_000, -150));
    expect(map?.scale).toBeCloseTo(scale, 9);
    expect(Math.abs((map?.offsetMs ?? 0) - 900)).toBeLessThan(200);
  });

  it("refuses close locks and ratios that are not a frame-rate change", () => {
    expect(
      fitTwoLocks({ fileMs: 0, videoMs: 0 }, { fileMs: 60_000, videoMs: 62_000 }),
    ).toBeUndefined();
    expect(
      fitTwoLocks({ fileMs: 0, videoMs: 0 }, { fileMs: 600_000, videoMs: 612_000 }),
    ).toBeUndefined();
    expect(
      fitTwoLocks({ fileMs: 0, videoMs: 3_000 }, { fileMs: 600_000, videoMs: 603_050 })?.scale,
    ).toBe(1);
  });
});

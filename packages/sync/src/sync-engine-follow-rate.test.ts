import { describe, expect, it } from "vitest";
import {
  CLIPS,
  driftTimeline,
  type FollowTrial,
  followTimeline,
  PAL_SPEEDUP,
  pausePoints,
  pauseTimeline,
  type Segment,
  seekTimeline,
  verifyPositions,
  worseCorrections,
} from "./testing";

// M5-T4d: SyncEngine.follow on a time-stretched film (23.976 fps subtitles on a 25 fps copy and
// the reverse), fake mic and fake clock.

const rates = (trial: FollowTrial) => trial.events.filter((e) => e.kind === "rate");
const cases = [PAL_SPEEDUP, 1 / PAL_SPEEDUP].flatMap((rate) =>
  CLIPS.map((clip, k) => [clip.id, rate, verifyPositions(4)[k] ?? 0, clip] as const),
);

describe("SyncEngine.follow: rate drift (M5-T4d)", () => {
  it.each(cases)(
    "%s at rate %d from %i: takes the film's rate and ends in sync",
    async (_, rate, startMs, clip) => {
      const segments = driftTimeline(startMs, rate);
      const trial = await followTimeline(clip, segments, 0);
      expect(trial.end.rateChanges).toBeGreaterThanOrEqual(1);
      expect(trial.end.rate).toBeCloseTo(rate, 1);
      expect(Math.abs(trial.end.rate - rate)).toBeLessThan(0.01);
      expect(worseCorrections(trial, segments)).toBe(0);
      // No follow loop: 250 s × 4.1–4.3 % ≈ 10.5 s off.
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(500);
      // Never from fewer than 3 re-checks (3 disjoint windows must line up).
      const first = trial.events.indexOf(rates(trial)[0] as FollowTrial["events"][number]);
      const checks = trial.events.slice(0, first).filter((e) => e.kind === "checked");
      expect(checks.length).toBeGreaterThanOrEqual(3);
    },
    60_000,
  );

  it.each(CLIPS.map((clip) => [clip.id, clip] as const))(
    "%s, drifting film paused 30 s: keeps the rate through the pause, ends in sync",
    async (_, clip) => {
      const at = pausePoints(2).gap[1] ?? 0;
      const segments = driftTimeline(at - 100_000, PAL_SPEEDUP, 30_000);
      const trial = await followTimeline(clip, segments, 0);
      const paused = trial.events.findIndex((e) => e.kind === "paused");
      expect(paused).toBeGreaterThan(trial.events.findIndex((e) => e.kind === "rate"));
      expect(trial.end.rate).toBeCloseTo(PAL_SPEEDUP, 1);
      expect(worseCorrections(trial, segments)).toBe(0);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(1_000); // no loop: 30 s + 10.5 s
    },
    60_000,
  );

  it.each(
    [15_000, -25_000].flatMap((jumpMs) => CLIPS.map((clip) => [clip.id, jumpMs, clip] as const)),
  )(
    "%s, drifting film seeked by %i ms after the rate is found: relocated, rate kept",
    async (_, jumpMs, clip) => {
      const from = verifyPositions(4)[1] ?? 0;
      const segments: Segment[] = [
        { play: from, ms: 160_000, rate: PAL_SPEEDUP },
        { play: from + 160_000 * PAL_SPEEDUP + jumpMs, ms: 120_000, rate: PAL_SPEEDUP },
      ];
      const trial = await followTimeline(clip, segments, 0);
      expect(trial.end.relocations).toBeGreaterThanOrEqual(1);
      const kinds = trial.events.map((e) => e.kind);
      // The seek is found with the rate already known (earlier jumps may be drift catch-ups).
      expect(kinds.indexOf("rate")).toBeGreaterThanOrEqual(0);
      expect(kinds.lastIndexOf("relocated")).toBeGreaterThan(kinds.indexOf("rate"));
      expect(worseCorrections(trial, segments)).toBe(0);
      expect(Math.abs(trial.end.rate - PAL_SPEEDUP)).toBeLessThan(0.01);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(750); // no loop: 15–25 s + 7 s of drift
    },
    60_000,
  );

  it("a film at rate 1 never gets a rate: lock errors, seeks and pauses", async () => {
    const from = verifyPositions(4)[2] ?? 0;
    const timelines: [Segment[], number][] = [
      [[{ play: from, ms: 250_000 }], 0],
      [[{ play: from, ms: 250_000 }], 1_200],
      [[{ play: from, ms: 250_000 }], -20_000],
      [seekTimeline(from, 15_000), 0],
      [seekTimeline(from, -25_000), 0],
      [pauseTimeline(pausePoints(1).midLine[0] ?? 0), 0],
    ];
    for (const clip of CLIPS)
      for (const [segments, lockErrorMs] of timelines) {
        const trial = await followTimeline(clip, segments, lockErrorMs);
        expect(trial.end).toMatchObject({ rateChanges: 0, rate: 1 });
      }
  }, 300_000);
});

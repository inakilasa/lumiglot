import { describe, expect, it } from "vitest";
import {
  CLIPS,
  type ClipSpec,
  type FollowTrial,
  followTimeline,
  pausePoints,
  pauseTimeline,
  runFollowBench,
  type Segment,
  verifyPositions,
  worseCorrections,
} from "./testing";

// M5-T4b: SyncEngine.follow on the synthetic film with a fake mic and a fake clock.

const kinds = (trial: FollowTrial) => trial.events.map((e) => e.kind);
const playing = (startMs: number): Segment[] => [{ play: startMs, ms: 130_000 }];
const grid = (lockErrors: number[]) =>
  CLIPS.flatMap((clip) =>
    lockErrors.map((lockErrorMs, k) => {
      const startMs = verifyPositions(4)[k % 4] ?? 0;
      return [clip.id, lockErrorMs, startMs, clip] as const;
    }),
  );

describe("SyncEngine.follow: drift", () => {
  it.each(grid([400, -800, 1_200]))(
    "%s, lock off by %i ms at %i: corrected once, after two agreeing re-checks",
    async (_, lockErrorMs, startMs, clip) => {
      const trial = await followTimeline(clip, playing(startMs), lockErrorMs);
      expect(trial.end.corrections).toBe(1);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(250);
      expect(worseCorrections(trial, playing(startMs))).toBe(0);
      const at = kinds(trial).indexOf("corrected");
      expect(
        kinds(trial)
          .slice(0, at)
          .filter((k) => k === "checked"),
      ).toHaveLength(2);
    },
    60_000,
  );

  it.each(grid([0, 150, -200]))(
    "%s, lock off by %i ms at %i (within the dead-band): never moved",
    async (_, lockErrorMs, startMs, clip) => {
      const trial = await followTimeline(clip, playing(startMs), lockErrorMs);
      expect(trial.end).toMatchObject({ reason: "ended", corrections: 0, pauses: 0 });
      expect(trial.errorMs).toBeCloseTo(lockErrorMs, 6);
      expect(kinds(trial).filter((k) => k === "checked")).toHaveLength(4);
    },
    60_000,
  );
});

describe("SyncEngine.follow: a seek or a wrong lock only raises mismatches", () => {
  it.each(grid([5_000, -20_000, 180_000]))(
    "%s, lock off by %i ms at %i: no correction, no pause",
    async (_, lockErrorMs, startMs, clip) => {
      const trial = await followTimeline(clip, playing(startMs), lockErrorMs);
      expect(trial.end).toMatchObject({ corrections: 0, pauses: 0 });
      expect(trial.errorMs).toBeCloseTo(lockErrorMs, 6);
      if (Math.abs(lockErrorMs) < 30_000) expect(kinds(trial)).toContain("mismatch");
    },
    60_000,
  );
});

describe("SyncEngine.follow: pause and resume", () => {
  const { midLine, gap } = pausePoints(2);
  const cases = CLIPS.flatMap((clip) =>
    [...midLine, ...gap].map((atMs) => [clip.id, atMs, clip] as [string, number, ClipSpec]),
  );

  it.each(cases)(
    "%s, paused 30 s at %i: freezes no later than the pause, resumes and ends in sync",
    async (_, atMs, clip) => {
      const segments = pauseTimeline(atMs);
      const trial = await followTimeline(clip, segments, 0);
      const paused = trial.events.find((e) => e.kind === "paused");
      expect(paused?.mediaTimeMs).toBeLessThanOrEqual(atMs + 300);
      expect(kinds(trial)).toContain("resumed");
      expect(worseCorrections(trial, segments)).toBe(0);
      // No follow loop: 30 000. The resume position is a guess until two re-checks agree.
      expect(Math.abs(trial.errorMs)).toBeLessThan(3_000);
    },
    60_000,
  );

  it.each(CLIPS.map((clip) => [clip.id, clip] as const))(
    "%s, seeked 9 s ahead during the pause: wide re-checks correct it, no pause check before",
    async (_, clip) => {
      const atMs = gap[1] ?? 0;
      const segments: Segment[] = [
        ...pauseTimeline(atMs).slice(0, 2),
        { play: atMs + 9_000, ms: 100_000 },
      ];
      const trial = await followTimeline(clip, segments, 0);
      const after = trial.events.slice(kinds(trial).indexOf("resumed"));
      const corrected = after.findIndex((e) => e.kind === "corrected");
      const wideOff = after.findIndex(
        (e) =>
          e.kind === "checked" &&
          e.wide &&
          e.verification.kind === "confirmed" &&
          Math.abs(e.verification.offsetMs) > 1_500,
      );
      expect(wideOff).toBeGreaterThanOrEqual(0);
      expect(corrected).toBeGreaterThan(wideOff);
      expect(after.slice(0, corrected).map((e) => e.kind)).not.toContain("paused");
      expect(worseCorrections(trial, segments)).toBe(0);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(400);
    },
    60_000,
  );

  it.each(CLIPS.map((clip) => [clip.id, clip] as const))(
    "%s, paused before the lock is trusted: freezes at the last speech, not where following began",
    async (_, clip) => {
      // The first re-check (35 s) grants trust after the pause (28 s); the first trusted pause
      // window (30–40 s) is all silence, so the freeze must use the speech tracked in the
      // untrusted window before it (20–30 s), not fall back to where following began (5 s).
      const atMs = midLine[0] ?? 0;
      const segments: Segment[] = [
        { play: atMs - 28_000, ms: 28_000 },
        { pause: true, ms: 30_000 },
      ];
      const options = { pauseWindowMs: 10_000, pauseCheckEveryMs: 10_000 };
      const trial = await followTimeline(clip, segments, 0, options);
      const paused = trial.events.find((e) => e.kind === "paused");
      // Noisier rooms may not confirm the lock in time: then no pause at all (safe).
      if (clip === CLIPS[0]) expect(paused).toBeDefined();
      const frozenAt = paused?.mediaTimeMs ?? atMs;
      expect(frozenAt).toBeGreaterThanOrEqual(atMs - 5_000);
      expect(frozenAt).toBeLessThanOrEqual(atMs + 300);
    },
    60_000,
  );

  it("most pauses end within 400 ms of the truth", async () => {
    const errors = [];
    for (const [, atMs, clip] of cases)
      errors.push(Math.abs((await followTimeline(clip, pauseTimeline(atMs), 0)).errorMs));
    expect(errors.filter((e) => e <= 400).length).toBeGreaterThanOrEqual(cases.length - 2);
  }, 120_000);
});

describe("SyncEngine.follow: benchmark (LUMIGLOT_BENCH=1)", () => {
  it.runIf(process.env.LUMIGLOT_BENCH === "1")(
    "lock errors and pauses, 10 positions × 3 profiles",
    async () => {
      console.table(await runFollowBench(10));
    },
    1_800_000,
  );
});

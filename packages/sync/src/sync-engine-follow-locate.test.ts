import { describe, expect, it } from "vitest";
import type { FollowEvent } from "./follow-types";
import { cancelsSearch } from "./follower-locate";
import {
  CLIPS,
  type ClipSpec,
  FOLLOW_TRANSCRIBERS,
  type FollowTrial,
  followTimeline,
  type Segment,
  worseCorrections,
} from "./testing";

// M5-T4f: on `lost`, a narrowed `locate` inside the follow loop (fake mic, fake clock).

const quiet = CLIPS[0] as ClipSpec;
const kinds = (trial: FollowTrial) => trial.events.map((e) => e.kind);
const AT = 516_377;
const SEEK_AT = 216_377;
const playing = (ms: number): Segment[] => [{ play: AT, ms }];
const byLocate = (trial: FollowTrial) =>
  trial.events.filter((e) => e.kind === "relocated" && e.via === "locate");
const clips = CLIPS.map((clip) => [clip.id, clip] as const);

describe("SyncEngine.follow: search on `lost` (M5-T4f)", () => {
  it.each(clips)(
    "%s, lock 3 min off: found by the search, never worse",
    async (_, clip) => {
      const segments = playing(300_000);
      const trial = await followTimeline(clip, segments, 180_000);
      expect(byLocate(trial)).toHaveLength(1);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(400);
      expect(worseCorrections(trial, segments)).toBe(0);
      const order = kinds(trial).filter((k) => ["lost", "searching", "searched"].includes(k));
      expect(order).toEqual(["lost", "searching", "searched"]);
      const searched = trial.events.find((e) => e.kind === "searched");
      expect(searched).toMatchObject({ outcome: "locked" });
      expect(trial.end.searches).toBe(1);
    },
    60_000,
  );

  it.each(clips)(
    "%s, a seek of +2 min: found by the search",
    async (_, clip) => {
      const segments: Segment[] = [
        { play: SEEK_AT, ms: 70_000 },
        { play: SEEK_AT + 190_000, ms: 250_000 },
      ];
      const trial = await followTimeline(clip, segments, 0);
      expect(byLocate(trial)).toHaveLength(1);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(400);
      expect(worseCorrections(trial, segments)).toBe(0);
    },
    60_000,
  );

  it.each(clips)(
    "%s, lock 8 min off (beyond the ±5 min search): the clock is kept",
    async (_, clip) => {
      const segments = playing(300_000);
      const trial = await followTimeline(clip, segments, 480_000);
      expect(byLocate(trial)).toHaveLength(0);
      expect(trial.errorMs).toBeCloseTo(480_000, 6);
      const outcomes = trial.events.flatMap((e) => (e.kind === "searched" ? [e.outcome] : []));
      expect(outcomes.every((o) => o === "budget")).toBe(true);
    },
    60_000,
  );

  it("a search that runs out of budget lets a later run of mismatches search again", async () => {
    const trial = await followTimeline(quiet, [{ play: 1_373_262, ms: 400_000 }], 480_000);
    expect(trial.events.find((e) => e.kind === "searched")).toMatchObject({ outcome: "budget" });
    expect(trial.end.searches).toBeGreaterThanOrEqual(2);
    expect(trial.errorMs).toBeCloseTo(480_000, 6);
  }, 60_000);

  it("a wrong envelope jump during a search (a chance peak) does not stop it: it is fixed", async () => {
    // Here a T4c relocation lands 17 s off (it does without the search too); the search goes on.
    const segments: Segment[] = [{ play: 1_887_393, ms: 300_000 }];
    const trial = await followTimeline(quiet, segments, 180_000);
    const relocations = trial.events.flatMap((e) => (e.kind === "relocated" ? [e.via] : []));
    expect(relocations).toEqual(["envelope", "locate"]);
    expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(400);
    const byLocateOnly = (e: FollowEvent) => e.kind === "relocated" && e.via === "locate";
    expect(worseCorrections(trial, segments, byLocateOnly)).toBe(0);
  }, 60_000);

  it("with `relocateRangeMs: 0`, `lost` is only reported", async () => {
    const trial = await followTimeline(quiet, playing(300_000), 180_000, {
      relocateRangeMs: 0,
    });
    expect(kinds(trial)).toContain("lost");
    expect(kinds(trial)).not.toContain("searching");
    expect(trial.end.searches).toBe(0);
    expect(trial.errorMs).toBeCloseTo(180_000, 6);
  }, 60_000);

  it.each([
    ["perfect", FOLLOW_TRANSCRIBERS.perfect],
    ["other scene", FOLLOW_TRANSCRIBERS["other scene"]],
  ])(
    "with a %s transcriber, a refuted resume (false pause after a far seek) searches too",
    async (_, words) => {
      // This +2 min seek is followed by a false pause (ADR-0003, T4c footnote 4).
      const at = 730_508;
      const segments: Segment[] = [
        { play: at, ms: 70_000 },
        { play: at + 190_000, ms: 250_000 },
      ];
      const trial = await followTimeline(quiet, segments, 0, {}, words);
      const order = kinds(trial).filter((k) =>
        ["unpaused", "lost", "searching", "relocated"].includes(k),
      );
      expect(order.slice(0, 4)).toEqual(["unpaused", "lost", "searching", "relocated"]);
      expect(byLocate(trial)).toHaveLength(1);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(400);
      expect(worseCorrections(trial, segments)).toBe(0);
    },
    60_000,
  );

  it.each([
    ["perfect", FOLLOW_TRANSCRIBERS.perfect],
    ["other scene", FOLLOW_TRANSCRIBERS["other scene"]],
  ])(
    "with a %s transcriber, the search still relocates once",
    async (_, words) => {
      const segments = playing(300_000);
      const trial = await followTimeline(quiet, segments, 180_000, {}, words);
      expect(byLocate(trial)).toHaveLength(1);
      expect(Math.abs(trial.errorMs)).toBeLessThanOrEqual(400);
      expect(worseCorrections(trial, segments)).toBe(0);
    },
    60_000,
  );
});

describe("cancelsSearch", () => {
  const confirmed = { kind: "confirmed", offsetMs: 0, score: 0.5, margin: 0.3 } as const;
  const checked = (wide: boolean): FollowEvent => ({
    kind: "checked",
    verification: confirmed,
    wide,
    mediaTimeMs: 0,
    heardMs: 0,
  });
  it.each([
    ["a narrow confirm", checked(false), true],
    ["a wide confirm (after a resume)", checked(true), false],
    ["a pause", { kind: "paused", mediaTimeMs: 0, heardMs: 0 }, true],
    ["a rate change", { kind: "rate", rate: 1.04, offsetMs: 0, mediaTimeMs: 0, heardMs: 0 }, false],
    [
      "a relocation by ASR (the search may still fix a wrong one)",
      { kind: "relocated", via: "asr", offsetMs: 9, mediaTimeMs: 0, heardMs: 0 },
      false,
    ],
    ["a correction", { kind: "corrected", offsetMs: 300, mediaTimeMs: 0, heardMs: 0 }, true],
    [
      "its own relocation",
      { kind: "relocated", via: "locate", offsetMs: 9, mediaTimeMs: 0, heardMs: 0 },
      false,
    ],
    ["a mismatch", { kind: "mismatch", suspectedMediaMs: 0, mediaTimeMs: 0, heardMs: 0 }, false],
    ["an unpause", { kind: "unpaused", offsetMs: 9, mediaTimeMs: 0, heardMs: 0 }, false],
  ] as const)("%s → %s", (_, event, cancels) => {
    expect(cancelsSearch(event as FollowEvent)).toBe(cancels);
  });
});

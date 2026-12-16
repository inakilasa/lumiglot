import { describe, expect, it } from "vitest";
import type { EnvelopeCandidates } from "./align";
import { alignWindowMs, decideLock, nextCheckpointMs } from "./lock-policy";

const found = (margin: number, starts = [61_000, 900_000, 4_000_000]): EnvelopeCandidates => ({
  candidates: starts.map((mediaStartMs, i) => ({
    mediaStartMs,
    score: 0.6 - i * 0.05,
    coarseScore: 0.55 - i * 0.05,
  })),
  margin,
});

describe("checkpoints", () => {
  it("grows the window 30 → 45 s, then slides every 10 s", () => {
    expect([0, 29_999, 30_000, 45_000, 54_999, 55_000].map((t) => nextCheckpointMs(t))).toEqual([
      30_000, 30_000, 45_000, 55_000, 55_000, 65_000,
    ]);
    expect([5_000, 30_000, 45_000, 300_000].map((t) => alignWindowMs(t))).toEqual([
      5_000, 30_000, 45_000, 45_000,
    ]);
  });

  it("rejects a policy that never advances", () => {
    expect(() => nextCheckpointMs(0, { listenStepsMs: [] })).toThrow(RangeError);
    expect(() => nextCheckpointMs(0, { listenStepsMs: [30_000, 20_000] })).toThrow(RangeError);
    expect(() => nextCheckpointMs(0, { slideStepMs: 0 })).toThrow(RangeError);
    expect(() => alignWindowMs(0, { slideStepMs: Number.NaN })).toThrow(RangeError);
    expect(() => nextCheckpointMs(Number.NaN)).toThrow(RangeError);
    expect(() => decideLock(-1, undefined)).toThrow(RangeError);
  });
});

describe("decideLock", () => {
  it("locks on a clear envelope peak from 30 s on", () => {
    expect(decideLock(30_000, found(0.08))).toEqual({
      kind: "lock",
      mediaStartMs: 61_000,
      score: 0.6,
      margin: 0.08,
    });
  });

  it("never locks before the first step, even when the margin looks good", () => {
    expect(decideLock(20_000, found(0.3))).toEqual({ kind: "listen", nextCheckMs: 30_000 });
  });

  it("keeps listening while ambiguous and the window still grows", () => {
    expect(decideLock(30_000, found(0.049))).toEqual({ kind: "listen", nextCheckMs: 45_000 });
    const custom = { listenStepsMs: [20_000, 30_000, 45_000] };
    expect(decideLock(20_000, found(0.02), custom)).toEqual({
      kind: "listen",
      nextCheckMs: 30_000,
    });
  });

  it("asks ASR to choose once ambiguous at full length (capped candidates)", () => {
    const decision = decideLock(45_000, found(0.01), { maxCandidates: 2 });
    expect(decision).toMatchObject({ kind: "confirm", margin: 0.01, nextCheckMs: 55_000 });
    expect(decision.kind === "confirm" && decision.candidates.map((c) => c.mediaStartMs)).toEqual([
      61_000, 900_000,
    ]);
  });

  it("treats a give-up (silence, no cues) as 'keep listening', never as a lock", () => {
    expect(decideLock(45_000, undefined)).toEqual({ kind: "listen", nextCheckMs: 55_000 });
    expect(decideLock(60_000, { candidates: [], margin: 1 })).toEqual({
      kind: "listen",
      nextCheckMs: 65_000,
    });
  });
});

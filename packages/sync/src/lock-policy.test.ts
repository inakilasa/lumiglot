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
  it("grows the window 25 → 45 s, then slides every 10 s", () => {
    const at = [0, 25_000, 29_999, 30_000, 45_000, 54_999, 55_000];
    expect(at.map((t) => nextCheckpointMs(t))).toEqual([
      25_000, 30_000, 30_000, 45_000, 55_000, 55_000, 65_000,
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
  it("from 30 s, locks a peak that persisted on the 0.05 gate, a new one only on 0.2", () => {
    const lock = { kind: "lock", mediaStartMs: 61_000, score: 0.6 };
    expect(decideLock(30_000, found(0.08), {}, undefined, true)).toEqual({ ...lock, margin: 0.08 });
    expect(decideLock(30_000, found(0.08))).toEqual({ kind: "listen", nextCheckMs: 45_000 });
    expect(decideLock(30_000, found(0.2))).toEqual({ ...lock, margin: 0.2 });
  });

  it("never locks before `firstLockMs`, even when the margin looks good", () => {
    expect(decideLock(25_000, found(0.3), {}, undefined, true)).toEqual({
      kind: "listen",
      nextCheckMs: 30_000,
    });
  });

  it("the strong margin never undercuts a raised minimum (tests force ASR with it)", () => {
    expect(decideLock(30_000, found(0.5), { minMargin: 2 }).kind).toBe("listen");
  });

  it("keeps listening while ambiguous and the window still grows", () => {
    expect(decideLock(30_000, found(0.049), {}, undefined, true)).toEqual({
      kind: "listen",
      nextCheckMs: 45_000,
    });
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

describe("decideLock with a raised margin (M7b-T5)", () => {
  const near = (start: number, m: number) => (start === 61_000 ? Math.max(m, 0.2) : m);

  it("does not lock a raised peak on the normal margin: listens, then asks ASR", () => {
    expect(decideLock(30_000, found(0.08), {}, near, true).kind).toBe("listen");
    const late = decideLock(45_000, found(0.08), {}, near);
    expect(late.kind).toBe("confirm");
    if (late.kind === "confirm") expect(late.candidates[0]?.mediaStartMs).toBe(61_000);
  });

  it("still locks it with the stronger margin, and others on the normal one", () => {
    expect(decideLock(30_000, found(0.25), {}, near).kind).toBe("lock");
    const other = found(0.08, [900_000, 61_000]);
    expect(decideLock(30_000, other, {}, near, true).kind).toBe("lock");
  });
});

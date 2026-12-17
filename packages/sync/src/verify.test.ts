import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { cueActivity } from "./cue-activity";
import { createRng } from "./testing/rng";
import { verifyLock } from "./verify";

const FRAME = 20;

/** Irregular dialogue: random line lengths and gaps (no repeating pattern). */
function dialogue(seed: number, untilMs: number): Cue[] {
  const rng = createRng(seed);
  const cues: Cue[] = [];
  for (let t = 1_000; t < untilMs; ) {
    const length = 600 + rng() * 3_000;
    cues.push({ id: String(cues.length), startMs: t, endMs: t + length, text: "x" });
    t += length + 200 + rng() * 4_000;
  }
  return cues;
}

/** Repeats the same 4 s pattern: every 4 s looks the same to the envelope. */
function periodic(untilMs: number): Cue[] {
  const cues: Cue[] = [];
  for (let t = 0; t < untilMs; t += 4_000)
    cues.push({ id: String(t), startMs: t, endMs: t + 2_000, text: "x" });
  return cues;
}

const cues = dialogue(7, 600_000);
const heard = (fromMs: number, ms = 30_000) => cueActivity(cues, fromMs, fromMs + ms, FRAME);

describe("verifyLock", () => {
  it("confirms a right lock with no offset", () => {
    const v = verifyLock(heard(200_000), cues, 200_000);
    expect(v).toMatchObject({ kind: "confirmed", offsetMs: 0 });
    if (v.kind === "confirmed") expect(v.margin).toBeGreaterThanOrEqual(0.2);
  });

  it.each([400, -1_200, 1_500])("measures a drift of %i ms", (drift) => {
    const v = verifyLock(heard(200_000 + drift), cues, 200_000);
    expect(v).toMatchObject({ kind: "confirmed", offsetMs: drift });
  });

  it("reports a mismatch (not a correction) beyond maxDriftMs", () => {
    const v = verifyLock(heard(208_000), cues, 200_000);
    expect(v).toMatchObject({ kind: "mismatch", mediaStartMs: 208_000 });
  });

  it("is unsure when the lock is far off and the truth is out of the context", () => {
    const v = verifyLock(heard(400_000), cues, 200_000);
    expect(v.kind).not.toBe("confirmed");
  });

  it("is unsure on silence", () => {
    const v = verifyLock(new Float32Array(1_500), cues, 200_000);
    expect(v).toEqual({ kind: "unsure", reason: "silent" });
  });

  it("is unsure when the cue pattern repeats (no margin)", () => {
    const loop = periodic(600_000);
    const v = verifyLock(cueActivity(loop, 100_000, 130_000, FRAME), loop, 100_000);
    expect(v).toEqual({ kind: "unsure", reason: "ambiguous" });
  });

  it("near the film start, searches from 0", () => {
    const v = verifyLock(heard(5_000), cues, 5_000);
    expect(v).toMatchObject({ kind: "confirmed", offsetMs: 0 });
  });

  it("refuses windows shorter than minWindowMs", () => {
    expect(verifyLock(heard(200_000, 20_000), cues, 200_000)).toEqual({
      kind: "unsure",
      reason: "short",
    });
  });

  const lastEnd = cues.reduce((end, cue) => Math.max(end, cue.endMs), 0);
  it.each([
    ["film start", 1_000, 5_000],
    ["film start", 6_000, -5_000],
    ["film end", lastEnd - 35_000, 5_000],
    ["film end", lastEnd - 40_000, -5_000],
  ])("near the %s (truth %i ms), a lock %i ms off is not confirmed", (_, truth, lockError) => {
    const v = verifyLock(heard(truth), cues, truth + lockError);
    expect(v.kind).not.toBe("confirmed");
  });

  it("rejects bad options", () => {
    const activity = heard(200_000);
    expect(() => verifyLock(activity, cues, Number.NaN)).toThrow(RangeError);
    expect(() => verifyLock(activity, cues, 0, { maxDriftMs: 40_000 })).toThrow(RangeError);
    expect(() => verifyLock(activity, cues, 0, { contextMs: Infinity })).toThrow(RangeError);
    expect(() => verifyLock(activity, cues, 0, { maxDriftMs: -1 })).toThrow(RangeError);
    expect(() => verifyLock(activity, cues, 0, { frameMs: 0 })).toThrow(RangeError);
    expect(() => verifyLock(activity, cues, 0, { frameMs: Number.NaN })).toThrow(RangeError);
  });
});

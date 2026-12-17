import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { agreeOffset, resumeMediaMs, speechOnset } from "./follow-policy";
import { MediaClock } from "./media-clock";
import type { Verification } from "./verify";

const confirmed = (offsetMs: number): Verification => ({
  kind: "confirmed",
  offsetMs,
  score: 0.8,
  margin: 0.4,
});
const o = { deadBandMs: 250, agreeMs: 400 };

describe("agreeOffset", () => {
  it("never applies one check alone", () => {
    expect(agreeOffset(undefined, confirmed(900), o)).toEqual({ pending: 900, settled: false });
  });

  it("applies the mean when two checks agree past the dead-band", () => {
    expect(agreeOffset(900, confirmed(700), o)).toEqual({ applyMs: 800, settled: false });
  });

  it("two checks that disagree: the newer one waits for the next", () => {
    expect(agreeOffset(900, confirmed(-900), o)).toEqual({ pending: -900, settled: false });
  });

  it("an offset within the dead-band settles and drops a pending one", () => {
    expect(agreeOffset(900, confirmed(-250), o)).toEqual({ settled: true });
  });

  it("unsure keeps a pending offset; a mismatch drops it", () => {
    const unsure: Verification = { kind: "unsure", reason: "silent" };
    const mismatch: Verification = { kind: "mismatch", mediaStartMs: 1, score: 0.5, margin: 0.1 };
    expect(agreeOffset(900, unsure, o)).toEqual({ pending: 900, settled: false });
    expect(agreeOffset(undefined, unsure, o)).toEqual({ settled: false });
    expect(agreeOffset(900, mismatch, o)).toEqual({ settled: false });
  });
});

describe("speechOnset", () => {
  const activity = Float32Array.from([0, 1, 0, 1, 1, 1, 0.6, 0, 1]);

  it("finds the first run long enough", () => {
    expect(speechOnset(activity, 0.5, 3)).toBe(3);
    expect(speechOnset(activity, 0.5, 1)).toBe(1);
    expect(speechOnset(activity, 0.7, 4)).toBeUndefined();
    expect(speechOnset(new Float32Array(), 0.5, 1)).toBeUndefined();
  });
});

describe("resumeMediaMs", () => {
  const cues: Cue[] = [
    { id: "1", startMs: 10_000, endMs: 14_000, text: "a" },
    { id: "2", startMs: 20_000, endMs: 22_000, text: "b" },
  ];
  const opts = { maxGapMs: 30_000, toleranceMs: 1_500 };

  it("a pause that cut a line resumes where it froze", () => {
    expect(resumeMediaMs(cues, 11_000, opts)).toBe(11_000);
  });

  it("a line about to end, or a gap: resumes at the next line", () => {
    expect(resumeMediaMs(cues, 13_000, opts)).toBe(20_000);
    expect(resumeMediaMs(cues, 15_000, opts)).toBe(20_000);
  });

  it("no line close enough: the freeze point", () => {
    expect(resumeMediaMs(cues, 15_000, { ...opts, maxGapMs: 1_000 })).toBe(15_000);
    expect(resumeMediaMs(cues, 30_000, opts)).toBe(30_000);
  });
});

describe("MediaClock", () => {
  it("runs at rate 1 from its anchor and shifts on a correction", () => {
    const clock = new MediaClock(1_000, 50_000);
    expect(clock.mediaAt(4_000)).toBe(53_000);
    clock.shift(-200);
    expect(clock.mediaAt(4_000)).toBe(52_800);
    expect(clock.runningSinceMs).toBe(1_000);
  });

  it("freezes, then resumes from a new anchor", () => {
    const clock = new MediaClock(0, 0);
    clock.freeze(7_000);
    expect(clock.paused).toBe(true);
    expect(clock.mediaAt(99_000)).toBe(7_000);
    expect(() => clock.shift(100)).toThrow();
    clock.resume(20_000, 9_000);
    expect(clock.paused).toBe(false);
    expect(clock.mediaAt(21_000)).toBe(10_000);
    expect(clock.runningSinceMs).toBe(20_000);
  });

  it("rejects a non-finite anchor", () => {
    expect(() => new MediaClock(0, Number.NaN)).toThrow(RangeError);
  });
});

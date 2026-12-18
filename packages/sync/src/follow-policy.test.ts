import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import {
  agreeOffset,
  nextSuspect,
  relocation,
  resumeMediaMs,
  SUSPECT_MAX_AGE,
  speechOnset,
} from "./follow-policy";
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
    const clock = new MediaClock(0, 1_000);
    const version = clock.version;
    clock.freeze(7_000); // heard ms: the film stopped at 8 s
    expect(clock.paused).toBe(true);
    expect(clock.version).not.toBe(version);
    expect(clock.frozeAt).toEqual({ heardMs: 7_000, mediaMs: 8_000 });
    expect(clock.mediaAt(99_000)).toBe(8_000);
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

describe("relocation (M5-T4c)", () => {
  const o = { maxDriftMs: 1_500, confirmMargin: 0.2 };
  const mismatchAt = (mediaStartMs: number, margin = 0.3): Verification => ({
    kind: "mismatch",
    mediaStartMs,
    score: 0.6,
    margin,
  });
  const unsure: Verification = { kind: "unsure", reason: "ambiguous" };

  it("jumps when this window's mismatch and its narrow check both point at the suspect", () => {
    expect(relocation(mismatchAt(115_100), confirmed(200), 100_000, 115_000, o)).toBe(15_200);
    expect(relocation(mismatchAt(79_000), confirmed(-300), 100_000, 80_000, o)).toBe(-20_300);
  });

  it("never jumps on a confirmed or unsure lock check, or an unconfirmed suspect", () => {
    expect(relocation(confirmed(0), confirmed(0), 100_000, 115_000, o)).toBeUndefined();
    expect(relocation(unsure, confirmed(0), 100_000, 115_000, o)).toBeUndefined();
    expect(relocation(mismatchAt(115_000), mismatchAt(0), 100_000, 115_000, o)).toBeUndefined();
    expect(relocation(mismatchAt(115_000), unsure, 100_000, 115_000, o)).toBeUndefined();
    expect(relocation(mismatchAt(115_000), undefined, 100_000, 115_000, o)).toBeUndefined();
  });

  it("never jumps on a weak mismatch or one pointing elsewhere", () => {
    expect(
      relocation(mismatchAt(115_000, 0.17), confirmed(0), 100_000, 115_000, o),
    ).toBeUndefined();
    expect(relocation(mismatchAt(125_000), confirmed(0), 100_000, 115_000, o)).toBeUndefined();
  });

  it("leaves offsets inside the drift band (or a wide confirm) to the agreement rule", () => {
    expect(relocation(mismatchAt(101_000), confirmed(100), 100_000, 101_000, o)).toBeUndefined();
    expect(relocation(mismatchAt(119_000), confirmed(4_000), 100_000, 115_000, o)).toBeUndefined();
  });
});

describe("nextSuspect", () => {
  const unsure: Verification = { kind: "unsure", reason: "silent" };
  const s = { mediaMs: 50_000, heardMs: 40_000, age: 0 };

  it("a mismatch names the suspect at the window end", () => {
    const v: Verification = { kind: "mismatch", mediaStartMs: 70_000, score: 0.5, margin: 0.1 };
    expect(nextSuspect(s, v, 30_000, 65_000)).toEqual({
      mediaMs: 100_000,
      heardMs: 65_000,
      age: 0,
    });
  });

  it("a confirm clears it; an unsure keeps it for SUSPECT_MAX_AGE checks", () => {
    const ok: Verification = { kind: "confirmed", offsetMs: 0, score: 0.6, margin: 0.3 };
    expect(nextSuspect(s, ok, 30_000, 65_000)).toBeUndefined();
    let kept: typeof s | undefined = s;
    for (let k = 0; k < SUSPECT_MAX_AGE; k++) kept = nextSuspect(kept, unsure, 30_000, 65_000);
    expect(kept).toMatchObject({ mediaMs: 50_000, heardMs: 40_000, age: SUSPECT_MAX_AGE });
    expect(nextSuspect(kept, unsure, 30_000, 95_000)).toBeUndefined();
    expect(nextSuspect(undefined, unsure, 30_000, 95_000)).toBeUndefined();
  });
});

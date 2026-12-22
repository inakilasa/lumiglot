import { describe, expect, it } from "vitest";
import { pickWindow, spreadWords } from "./text-windows";

/** VAD frames (20 ms): `pattern` as [speech?, ms] runs. */
const frames = (...pattern: [boolean, number][]) =>
  Float32Array.from(pattern.flatMap(([on, ms]) => Array(ms / 20).fill(on ? 1 : 0)));
const policy = {
  minWindowMs: 3_000,
  minSpeechMs: 1_500,
  maxWindowMs: 10_000,
  pauseSearchMs: 1_000,
};

describe("pickWindow", () => {
  it("waits for enough audio and enough speech", () => {
    expect(pickWindow(frames([true, 2_000]), 0, policy)).toBeUndefined();
    expect(pickWindow(frames([false, 2_000], [true, 1_000]), 0, policy)).toBeUndefined();
  });

  it("ends at the newest pause so no word is cut", () => {
    const w = pickWindow(
      frames([true, 2_000], [false, 400], [true, 1_000], [false, 300], [true, 500]),
      1_000,
      policy,
    );
    expect(w).toEqual({ fromMs: 1_000, toMs: 1_000 + 3_540 }); // middle of the 300 ms pause
  });

  it("keeps only the newest maxWindowMs of fresh audio", () => {
    const w = pickWindow(frames([true, 15_000]), 0, policy);
    expect(w).toEqual({ fromMs: 5_000, toMs: 15_000 });
  });
});

describe("spreadWords", () => {
  it("places words over the speech frames, in order", () => {
    const heard = spreadWords(["a", "b"], frames([false, 1_000], [true, 2_000]));
    const before = heard.map((h) => h.beforeEndMs);
    expect(before[0]).toBeGreaterThan(before[1] ?? 0);
    expect(before[0]).toBeLessThan(2_000);
    expect(spreadWords(["a"], frames([false, 1_000]))[0]?.beforeEndMs).toBeCloseTo(490, -1);
  });
});

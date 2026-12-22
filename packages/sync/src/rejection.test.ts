import { describe, expect, it } from "vitest";
import {
  DEFAULT_REJECTION_RULE,
  nearRejected,
  requiredAsrScore,
  requiredMargin,
} from "./rejection";

describe("rejected position (M7b-T5)", () => {
  // Rejected at film 10:00 at wall 1 000 ms; the new search starts listening 500 ms later.
  const near = nearRejected({ mediaTimeMs: 600_000, atMs: 1_000 }, 1_500);

  it("projects the rejected position forward: the film kept playing", () => {
    expect(near(600_500, 0)).toBe(true);
    expect(near(630_500, 30_000)).toBe(true);
    expect(near(600_500, 30_000)).toBe(false); // the old position, not moved on
  });

  it("covers lock imprecision but not a truth a few seconds away", () => {
    expect(near(630_500 + 1_900, 30_000)).toBe(true);
    expect(near(630_500 - 2_000, 30_000)).toBe(true);
    expect(near(630_500 + 3_000, 30_000)).toBe(false);
    expect(near(630_500 - 5_000, 30_000)).toBe(false);
  });

  it("never projects backwards when the clocks disagree", () => {
    const early = nearRejected({ mediaTimeMs: 600_000, atMs: 5_000 }, 1_000);
    expect(early(600_000, 0)).toBe(true);
  });

  it("paused at the tap: anywhere from the paused position to the full projection", () => {
    const paused = nearRejected({ mediaTimeMs: 600_000, atMs: 1_000, playing: false }, 1_500);
    expect(paused(600_000, 30_000)).toBe(true); // still paused
    expect(paused(615_000, 30_000)).toBe(true); // resumed some time after the tap
    expect(paused(630_500, 30_000)).toBe(true); // played all along
    expect(paused(633_000, 30_000)).toBe(false);
    expect(paused(597_000, 30_000)).toBe(false);
  });

  it("rejects a bad radius", () => {
    expect(() => nearRejected({ mediaTimeMs: 0, atMs: 0 }, 0, -1)).toThrow(RangeError);
    expect(() => nearRejected({ mediaTimeMs: 0, atMs: 0 }, 0, Number.NaN)).toThrow(RangeError);
  });

  it("asks for stronger evidence near it, the usual one elsewhere", () => {
    expect(requiredMargin(false, 0.05)).toBe(0.05);
    expect(requiredMargin(true, 0.05)).toBe(DEFAULT_REJECTION_RULE.minMargin);
    expect(requiredMargin(true, 2)).toBe(2); // a stricter policy stays stricter
    expect(requiredAsrScore(false, 0.8)).toBe(0.8);
    expect(requiredAsrScore(true, 0.8)).toBe(Number.POSITIVE_INFINITY);
  });
});

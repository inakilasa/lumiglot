import { describe, expect, it } from "vitest";
import { FIT_MAX_PX, FIT_MIN_PX, fitCap, largestFitting, scaledFit } from "./fit-size";

describe("fit size", () => {
  it("is big by default and follows the learner's scale, within limits", () => {
    expect(fitCap(768, 1)).toBeCloseTo(76.8);
    expect(fitCap(768, 2)).toBeCloseTo(153.6);
    expect(fitCap(4_000, 2)).toBe(FIT_MAX_PX);
    expect(fitCap(100, 0.5)).toBe(FIT_MIN_PX);
  });
  it("uses the cap when everything fits", () => {
    expect(largestFitting(80, () => true)).toBe(80);
  });
  it("finds the largest size that fits", () => {
    const size = largestFitting(160, (s) => s <= 55);
    expect(size).toBeLessThanOrEqual(55);
    expect(size).toBeGreaterThan(53);
  });
  it("never goes under the minimum", () => {
    expect(largestFitting(160, () => false)).toBe(FIT_MIN_PX);
  });
});

describe("scaledFit", () => {
  it("makes a box-limited line smaller when the learner asks for smaller", () => {
    expect(scaledFit(48, 0.75)).toBe(36);
  });
  it("never goes under the smallest size, and leaves larger scales to the cap", () => {
    expect(scaledFit(16, 0.75)).toBe(FIT_MIN_PX);
    expect(scaledFit(60, 1.5)).toBe(60);
  });
});

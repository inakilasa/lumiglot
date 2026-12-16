import { describe, expect, it } from "vitest";
import { bestPeak, correlateAtLags } from "./correlate";

describe("correlateAtLags", () => {
  const track = Float32Array.from([0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0]);

  it("scores 1 where the pattern matches exactly", () => {
    const scores = correlateAtLags(Float32Array.from([1, 1, 0, 1]), track);
    expect(scores).toHaveLength(9);
    expect(scores[2]).toBeCloseTo(1);
    expect(bestPeak(scores, 0).index).toBe(2);
  });

  it("is scale-invariant (a quieter, offset envelope matches as well)", () => {
    const scores = correlateAtLags(Float32Array.from([0.6, 0.6, 0.2, 0.6]), track);
    expect(scores[2]).toBeCloseTo(1);
  });

  it("scores 0 for windows without variance and for a flat pattern", () => {
    const flatTrack = Float32Array.from([1, 1, 1, 1, 1]);
    expect([...correlateAtLags(Float32Array.from([1, 0]), flatTrack)].every((v) => v === 0)).toBe(
      true,
    );
    expect([...correlateAtLags(Float32Array.from([1, 1]), track)].every((v) => v === 0)).toBe(true);
  });

  it("evaluates only the requested lags and skips out-of-range ones", () => {
    const scores = correlateAtLags(Float32Array.from([1, 1, 0, 1]), track, -1, 3);
    expect(scores).toHaveLength(5);
    expect(scores[0]).toBe(0);
    expect(scores[3]).toBeCloseTo(1); // lag 2
  });
});

describe("bestPeak", () => {
  it("reports the best rival outside the exclusion zone", () => {
    const peak = bestPeak(Float32Array.from([0.1, 0.5, 0.9, 0.8, 0.2, 0.6]), 1);
    expect(peak).toMatchObject({ index: 2 });
    expect(peak.score).toBeCloseTo(0.9);
    expect(peak.runnerUp).toBeCloseTo(0.6);
  });

  it("has no rival when everything is excluded", () => {
    expect(bestPeak(Float32Array.from([0.3, 0.4]), 5).runnerUp).toBe(0);
  });

  it("returns index -1 for no scores", () => {
    expect(bestPeak(new Float32Array(0), 1).index).toBe(-1);
  });
});

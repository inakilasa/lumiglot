import { describe, expect, it } from "vitest";
import { captureLagMs } from "./capture-lag";

describe("captureLagMs", () => {
  it("is the worklet block plus the detector's unfinished frame, from real sizes", () => {
    // 2048 samples at 48 kHz = 42.67 ms; 160 samples held at 16 kHz = 10 ms.
    expect(
      captureLagMs({ contextRate: 48_000, detectorRate: 16_000, pendingDetectorSamples: 160 }),
    ).toBeCloseTo(52.67, 1);
  });

  it("follows the context rate and an empty detector", () => {
    expect(
      captureLagMs({ contextRate: 44_100, detectorRate: 16_000, pendingDetectorSamples: 0 }),
    ).toBeCloseTo(46.44, 1);
    expect(
      captureLagMs({
        contextRate: 16_000,
        detectorRate: 16_000,
        pendingDetectorSamples: 0,
        blockSamples: 1_024,
      }),
    ).toBe(64);
  });
});

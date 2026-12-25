import { describe, expect, it } from "vitest";
import { captureLagMs } from "./capture-lag";

describe("captureLagMs", () => {
  it("is the detector's unfinished frame, from its real size and rate", () => {
    expect(captureLagMs({ detectorRate: 16_000, pendingDetectorSamples: 160 })).toBe(10);
    expect(captureLagMs({ detectorRate: 16_000, pendingDetectorSamples: 0 })).toBe(0);
  });
});

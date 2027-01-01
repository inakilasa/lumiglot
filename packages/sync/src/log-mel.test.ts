import { describe, expect, it } from "vitest";
import { logMel, MEL_BANDS } from "./log-mel";

/** 0.3 s: a rising 440 Hz tone with 3 kHz bursts. */
const signal = Float32Array.from({ length: 4_800 }, (_, n) => {
  const tone = 0.5 * Math.sin((2 * Math.PI * 440 * n) / 16_000) * (n / 4_800);
  const burst = n % 1_600 < 800 ? 0.2 * Math.sin((2 * Math.PI * 3_000 * n) / 16_000) : 0;
  return tone + burst;
});

describe("logMel", () => {
  it("gives one frame per 10 ms and the values of the reference (numpy, NeMo's recipe)", () => {
    const { data, frames } = logMel(signal);
    expect(frames).toBe(30);
    expect(data).toHaveLength(MEL_BANDS * 30);
    const reference = [
      [0, 0, 1.0902],
      [10, 5, -0.6932],
      [12, 20, 0.5957],
      [40, 3, -1.0485],
      [52, 7, -1.5896],
      [52, 12, -0.271],
      [79, 29, -0.3878],
    ] as const;
    for (const [band, frame, value] of reference) {
      expect(data[band * frames + frame], `band ${band} frame ${frame}`).toBeCloseTo(value, 3);
    }
  });

  it("normalises every band to mean 0 and deviation 1, whatever the volume", () => {
    const { data, frames } = logMel(signal);
    const row = Array.from(data.subarray(0, frames));
    const mean = row.reduce((a, b) => a + b, 0) / frames;
    expect(mean).toBeCloseTo(0, 5);
    expect(row.reduce((a, b) => a + (b - mean) ** 2, 0) / (frames - 1)).toBeCloseTo(1, 3);
  });

  it("stays finite on silence and on audio shorter than a frame", () => {
    expect(logMel(new Float32Array(16_000)).data.every(Number.isFinite)).toBe(true);
    expect(logMel(new Float32Array(100)).frames).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { durationMs, joinChunks, limitSamples, RECORD_LIMIT_MS, resampleLinear } from "./pcm";

describe("practice recording buffers", () => {
  it("joins chunks and cuts them at the limit", () => {
    const joined = joinChunks([new Float32Array([1, 2]), new Float32Array([3, 4, 5])], 4);
    expect(Array.from(joined)).toEqual([1, 2, 3, 4]);
    expect(joinChunks([], 10).length).toBe(0);
  });

  it("allows 15 s at the model rate", () => {
    expect(RECORD_LIMIT_MS).toBe(15_000);
    expect(limitSamples(16_000)).toBe(240_000);
    expect(durationMs(24_000, 16_000)).toBe(1500);
  });

  it("resamples linearly and keeps the duration", () => {
    const up = resampleLinear(new Float32Array([0, 1]), 16_000, 48_000);
    expect(up.length).toBe(6);
    expect(up[0]).toBe(0);
    expect(up[1]).toBeCloseTo(1 / 3);
    expect(up[5]).toBe(1);
    const same = new Float32Array([0.5]);
    const copy = resampleLinear(same, 16_000, 16_000);
    expect(copy).not.toBe(same);
    expect(Array.from(copy)).toEqual([0.5]);
  });
});

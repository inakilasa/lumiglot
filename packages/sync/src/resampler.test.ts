import { describe, expect, it } from "vitest";
import { StreamResampler } from "./resampler";

const sine = (rate: number, hz: number, seconds: number) =>
  Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) =>
    Math.sin((2 * Math.PI * hz * i) / rate),
  );

describe("StreamResampler", () => {
  it("keeps one 16 kHz output sample per 3 input samples at 48 kHz", () => {
    const out = new StreamResampler(48_000, 16_000).push(new Float32Array(4_800));
    expect(out.length).toBe(1_600);
  });

  it("averages each bin", () => {
    const out = new StreamResampler(48_000, 16_000).push(Float32Array.from([1, 2, 3, 4, 5, 6]));
    expect(Array.from(out)).toEqual([2, 5]);
  });

  it("gives the same samples however the input is chunked (44.1 kHz, no gaps)", () => {
    const input = sine(44_100, 440, 0.5);
    const whole = new StreamResampler(44_100, 16_000).push(input);
    const parts = new StreamResampler(44_100, 16_000);
    const pieces: Float32Array[] = [];
    for (let at = 0; at < input.length; at += 128)
      pieces.push(parts.push(input.slice(at, at + 128)));
    const joined = Float32Array.from(pieces.flatMap((p) => Array.from(p)));
    expect(joined.length).toBe(whole.length);
    for (let i = 0; i < whole.length; i++) expect(joined[i]).toBeCloseTo(whole[i] ?? 0, 4);
  });

  it("keeps a speech-band tone's level", () => {
    const out = new StreamResampler(48_000, 16_000).push(sine(48_000, 300, 1));
    const peak = out.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    expect(peak).toBeGreaterThan(0.95);
  });

  it("passes 16 kHz through", () => {
    const input = Float32Array.from([0.1, -0.2, 0.3]);
    expect(Array.from(new StreamResampler(16_000, 16_000).push(input))).toEqual(Array.from(input));
  });

  it("rejects bad rates", () => {
    expect(() => new StreamResampler(0, 16_000)).toThrow(RangeError);
    expect(() => new StreamResampler(48_000, Number.NaN)).toThrow(RangeError);
  });
});

import { describe, expect, it } from "vitest";
import { MediaClock } from "./media-clock";
import { fitRate, type RatePoint, RateTracker, stretchActivity } from "./rate-drift";

// M5-T4d: rate fit from re-check observations, activity stretch, clock rate.

const PAL = 25 / 23.976;
/** Observations every 30 s from heard 20 s, film at `rate` from 100 000, with per-point noise. */
const line = (rate: number, noise: number[] = [0, 0, 0, 0]): RatePoint[] =>
  noise.map((n, k) => {
    const heardMs = 20_000 + k * 30_000;
    return { heardMs, mediaMs: 100_000 + rate * heardMs + n };
  });

describe("fitRate", () => {
  it.each([PAL, 1 / PAL, 1.03, 0.97])("finds rate %d from 3 or 4 lined-up observations", (rate) => {
    for (const points of [line(rate).slice(0, 3), line(rate, [120, -150, 90, -60])]) {
      const fit = fitRate(points, 1);
      expect(fit?.rate).toBeCloseTo(rate, 2);
      expect(fit?.confirmed).toBe(false); // mismatches only: no trust for pause checks
      expect(fit?.mediaAt(110_000)).toBeCloseTo(100_000 + rate * 110_000, -3);
    }
  });

  it("needs 3 observations spanning 50 s", () => {
    expect(fitRate(line(PAL).slice(0, 2), 1)).toBeUndefined();
    const close = [0, 20_000, 40_000].map((h) => ({ heardMs: h, mediaMs: PAL * h }));
    expect(fitRate(close, 1)).toBeUndefined();
  });

  it("keeps a steady film and a small drift for the dead-band corrections", () => {
    expect(fitRate(line(1, [150, -150, 150, -150]), 1)).toBeUndefined();
    expect(fitRate(line(24 / 23.976), 1)).toBeUndefined(); // 0.1 %
    expect(fitRate(line(PAL), PAL)).toBeUndefined(); // the clock already runs at it
    expect(fitRate(line(PAL, [0, 0, 0, 0]), PAL * 1.005)).toBeUndefined();
  });

  it("refuses slopes that are no frame-rate mismatch", () => {
    expect(fitRate(line(1.08), 1)).toBeUndefined();
    expect(fitRate(line(0.9), 1)).toBeUndefined();
  });

  it("refuses a seek (a step between flat stretches), even one with small residuals", () => {
    const step = (s: number): RatePoint[] =>
      line(1).map((p, k) => (k >= 2 ? { ...p, mediaMs: p.mediaMs + s } : p));
    for (const s of [700, 2_000, -1_500, 5_000]) {
      expect(fitRate(step(s), 1)).toBeUndefined();
      expect(fitRate(step(s).slice(0, 3), 1)).toBeUndefined();
      expect(fitRate(step(s).slice(1), 1)).toBeUndefined();
    }
  });

  it("refuses observations off the line (a chance peak)", () => {
    expect(fitRate(line(PAL, [0, 900, 0]).slice(0, 3), 1)).toBeUndefined();
  });

  it("drops an older observation on another line: fits the last 3", () => {
    const points = line(PAL);
    const seeked = [{ ...(points[0] as RatePoint), mediaMs: 0 }, ...points.slice(1)];
    expect(fitRate(seeked, 1)?.rate).toBeCloseTo(PAL, 3);
  });
});

describe("RateTracker", () => {
  const confirmed = (offsetMs: number, margin = 0.3) =>
    ({ kind: "confirmed", offsetMs, score: 0.6, margin }) as const;

  it("observes sure re-checks at the middle of their window, mismatches included", () => {
    const tracker = new RateTracker();
    // Window start on the clock + offset, plus half the film span: the film at heard 20, 50, 80 s.
    tracker.observe(confirmed(850), 105_000, 30_000, 20_000);
    tracker.observe(
      { kind: "mismatch", mediaStartMs: 137_135, score: 0.5, margin: 0.3 },
      135_000,
      30_000,
      50_000,
    );
    const weak = { kind: "mismatch", mediaStartMs: 150_000, score: 0.3, margin: 0.07 } as const;
    tracker.observe(weak, 165_000, 30_000, 65_000); // too unsure for an observation: ignored
    tracker.observe({ kind: "unsure", reason: "ambiguous" }, 165_000, 30_000, 65_000);
    expect(tracker.fit(1)).toBeUndefined();
    tracker.observe(confirmed(3_415), 165_000, 30_000, 80_000);
    expect(tracker.fit(1)).toMatchObject({ confirmed: true });
    expect(tracker.fit(1)?.rate).toBeCloseTo(PAL, 2);
    tracker.reset();
    expect(tracker.fit(1)).toBeUndefined();
  });
});

describe("stretchActivity", () => {
  it("resamples onto the film timeline by linear interpolation", () => {
    const activity = Float32Array.from([0, 1, 0, 1]);
    expect(stretchActivity(activity, 1)).toBe(activity);
    expect(Array.from(stretchActivity(activity, 2))).toEqual([0, 0.5, 1, 0.5, 0, 0.5, 1, 1]);
    expect(stretchActivity(new Float32Array(1_000), PAL)).toHaveLength(1_043);
    expect(stretchActivity(new Float32Array(1_000), 1 / PAL)).toHaveLength(959);
  });
});

describe("MediaClock rate", () => {
  it("runs at its rate from the new anchor, through a pause and a correction", () => {
    const clock = new MediaClock(0, 1_000);
    expect(clock.mediaAt(10_000)).toBe(11_000);
    clock.setRate(10_000, 11_200, 1.04);
    expect(clock.rate).toBe(1.04);
    expect(clock.mediaAt(20_000)).toBeCloseTo(21_600, 6);
    clock.shift(-100);
    expect(clock.mediaAt(20_000)).toBeCloseTo(21_500, 6);
    clock.freeze(20_000);
    expect(clock.frozeAt).toEqual({ heardMs: 20_000, mediaMs: 21_500 });
    expect(clock.mediaAt(25_000)).toBe(21_500);
    expect(() => clock.setRate(20_000, 21_500, 1)).toThrow();
    clock.resume(30_000, 21_500);
    expect(clock.mediaAt(40_000)).toBeCloseTo(31_900, 6);
  });

  it("refuses a rate that is not finite and positive", () => {
    const clock = new MediaClock(0, 0);
    for (const rate of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => clock.setRate(0, 0, rate)).toThrow(RangeError);
  });
});

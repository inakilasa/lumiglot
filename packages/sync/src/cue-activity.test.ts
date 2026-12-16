import { describe, expect, it } from "vitest";
import { cueActivity, downsample } from "./cue-activity";

const cue = (startMs: number, endMs: number) => ({ id: "x", startMs, endMs, text: "x" });

describe("cueActivity", () => {
  it("sets the frames covered by cues, relative to fromMs", () => {
    const frames = cueActivity([cue(1_040, 1_100), cue(1_190, 1_500)], 1_000, 1_200, 20);
    expect([...frames]).toEqual([0, 0, 1, 1, 1, 0, 0, 0, 0, 1]);
  });

  it("ignores cues outside the range", () => {
    expect([...cueActivity([cue(0, 500), cue(2_000, 2_500)], 1_000, 1_100, 50)]).toEqual([0, 0]);
  });

  it("returns an empty envelope for an empty or reversed range", () => {
    expect(cueActivity([cue(0, 10)], 100, 50, 20)).toHaveLength(0);
  });
});

describe("downsample", () => {
  it("averages groups, including a last partial group", () => {
    expect([...downsample(Float32Array.from([1, 0, 1, 1, 0]), 2)]).toEqual([0.5, 1, 0]);
  });

  it("returns the input for factor 1", () => {
    const values = Float32Array.from([1, 2]);
    expect(downsample(values, 1)).toBe(values);
  });
});

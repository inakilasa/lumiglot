import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { recentLines } from "./recent-lines";

const cues: Cue[] = Array.from({ length: 10 }, (_, i) => ({
  id: `c${i}`,
  startMs: i * 1_000,
  endMs: i * 1_000 + 800,
  text: `Line ${i}`,
}));

describe("recentLines", () => {
  it("gives the last lines that started, oldest first", () => {
    expect(recentLines(cues, 6_500, 5).map((l) => l.cue.id)).toEqual([
      "c2",
      "c3",
      "c4",
      "c5",
      "c6",
    ]);
  });
  it("keeps the track position of each line", () => {
    expect(recentLines(cues, 3_000, 2).map((l) => l.index)).toEqual([2, 3]);
  });
  it("has fewer lines at the start and none before the first", () => {
    expect(recentLines(cues, 1_200, 5)).toHaveLength(2);
    expect(recentLines(cues, -1, 5)).toEqual([]);
    expect(recentLines([], 5_000, 5)).toEqual([]);
  });
  it("shows what was before when the film jumps back", () => {
    expect(recentLines(cues, 500, 5).map((l) => l.index)).toEqual([0]);
  });
});

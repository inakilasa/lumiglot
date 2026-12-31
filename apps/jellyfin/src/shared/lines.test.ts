import { describe, expect, it } from "vitest";
import { lineNow, lineParts, nextStart, previousStart, startedLine } from "./lines";
import type { Line } from "./schemas";

const line = (startMs: number, endMs: number, text = "x"): Line => ({
  startMs,
  endMs,
  text,
  native: "",
  words: [],
});
const lines = [line(1_000, 2_000), line(5_000, 7_000), line(8_000, 9_000)];

describe("time", () => {
  it("finds the started line and the one being said", () => {
    expect([0, 1_000, 3_000, 5_500, 99_000].map((ms) => startedLine(lines, ms))).toEqual([
      -1, 0, 0, 1, 2,
    ]);
    expect(lineNow(lines, 3_000)).toBeNull();
    expect(lineNow(lines, 5_500)).toBe(lines[1]);
  });

  it("goes to the start of a line, then to the one before", () => {
    expect(previousStart(lines, 6_900)).toBe(5_000);
    expect(previousStart(lines, 5_300)).toBe(1_000);
    expect(previousStart(lines, 200)).toBe(0);
    expect(nextStart(lines, 5_300)).toBe(8_000);
    expect(nextStart(lines, 8_500)).toBeNull();
  });
});

describe("lineParts", () => {
  const word = (key: string, surface = key) => ({ key, surface, gloss: "…" });
  const text = "- Don’t turn it off, lighthouse-keeper; the keeper's 40!";

  it("gives the line back and marks words, not numbers", () => {
    const parts = lineParts({ text, words: [] }, new Set());
    expect(parts.map((part) => part.text).join("")).toBe(text);
    expect(parts.filter((part) => part.isWord).map((part) => part.text)).toEqual([
      "Don’t",
      "turn",
      "it",
      "off",
      "lighthouse-keeper",
      "the",
      "keeper's",
    ]);
  });

  it("starts a word after a dialogue dash or a quote", () => {
    const parts = lineParts({ text: "-What 'now'?", words: [] }, new Set());
    expect(parts.filter((part) => part.isWord).map((part) => part.index)).toEqual([1, 7]);
  });

  it("marks hard words and whole expressions, not known ones", () => {
    const words = [word("turn off", "turn it off"), word("lighthouse")];
    const hard = (known: string[]) =>
      lineParts({ text, words }, new Set(known))
        .filter((part) => part.hard)
        .map((part) => part.text);
    expect(hard([])).toEqual(["turn", "it", "off", "lighthouse-keeper"]);
    expect(hard(["turn off"])).toEqual(["lighthouse-keeper"]);
  });
});

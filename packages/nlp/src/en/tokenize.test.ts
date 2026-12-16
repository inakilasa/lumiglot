import { describe, expect, it } from "vitest";
import { tokenizeEn } from "./tokenize";

describe("tokenizeEn", () => {
  it("keeps words with offsets and normalised forms, drops numbers and punctuation", () => {
    expect(tokenizeEn("Don’t move, Neo! 1999")).toEqual([
      { text: "Don’t", normal: "don't", index: 0 },
      { text: "move", normal: "move", index: 6 },
      { text: "Neo", normal: "neo", index: 12, afterPunctuation: true },
    ]);
  });

  it("does not mark the first word or words after spaces only", () => {
    expect(tokenizeEn("— Hi there").map((t) => t.afterPunctuation)).toEqual([undefined, undefined]);
  });

  it("returns nothing for an empty or symbol-only line", () => {
    expect(tokenizeEn("")).toEqual([]);
    expect(tokenizeEn("♪ ... ♪")).toEqual([]);
  });
});

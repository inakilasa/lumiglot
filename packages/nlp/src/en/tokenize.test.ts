import { describe, expect, it } from "vitest";
import { tokenizeEn } from "./tokenize";

describe("tokenizeEn", () => {
  it("keeps words with offsets and normalised forms, drops numbers and punctuation", () => {
    expect(tokenizeEn("Don’t move, Neo! 1999")).toEqual([
      { text: "Don’t", normal: "don't", index: 0 },
      { text: "move", normal: "move", index: 6 },
      { text: "Neo", normal: "neo", index: 12 },
    ]);
  });

  it("returns nothing for an empty or symbol-only line", () => {
    expect(tokenizeEn("")).toEqual([]);
    expect(tokenizeEn("♪ ... ♪")).toEqual([]);
  });
});

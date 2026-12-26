import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CEFR_RANK_CUTOFF, isAboveLevel, parseFrequencyList, wordRank } from "./frequency";

const list = parseFrequencyList("you\ni\nthe\ndon\n\nThe\nrabbit\n");

describe("parseFrequencyList", () => {
  it("ranks words by line, skipping blanks and repeats (case-insensitive)", () => {
    expect([...list]).toEqual([
      ["you", 1],
      ["i", 2],
      ["the", 3],
      ["don", 4],
      ["rabbit", 5],
    ]);
  });

  it("never fails on arbitrary text and ranks stay consecutive", async () => {
    await fc.assert(
      fc.property(fc.string(), (text) => {
        const ranks = [...parseFrequencyList(text).values()];
        return ranks.every((rank, i) => rank === i + 1);
      }),
    );
  });
});

describe("wordRank", () => {
  it("ignores case and looks contractions up by their first part", () => {
    expect(wordRank("The", list)).toBe(3);
    expect(wordRank("Don't", list)).toBe(4);
    expect(wordRank("rabbit’s", list)).toBe(5);
    expect(wordRank("matrix", list)).toBeUndefined();
    expect(wordRank("i'clock", list)).toBeUndefined(); // only real contraction endings
  });

  it("does not highlight a rare word that starts a line (known interim trade-off)", () => {
    expect(isAboveLevel("eradicate", list, "A1")).toBe(true);
    expect(isAboveLevel("Eradicate", list, "A1")).toBe(false);
  });
});

describe("isAboveLevel", () => {
  const ranked = parseFrequencyList(
    Array.from({ length: 30_000 }, (_, i) => `w${String.fromCharCode(97 + (i % 26))}${i}`).join(
      "\n",
    ),
  );
  const atRank = (rank: number) => [...ranked.keys()][rank - 1] ?? "";

  it("highlights words rarer than the level's cutoff only", () => {
    expect(isAboveLevel(atRank(CEFR_RANK_CUTOFF.B1), ranked, "B1")).toBe(false);
    expect(isAboveLevel(atRank(CEFR_RANK_CUTOFF.B1 + 1), ranked, "B1")).toBe(true);
    expect(isAboveLevel(atRank(CEFR_RANK_CUTOFF.B1 + 1), ranked, "C1")).toBe(false);
  });

  it("treats unlisted words as rare, skips capitalised words (names) and numbers", () => {
    expect(isAboveLevel("eradicate", list, "C2")).toBe(true);
    expect(isAboveLevel("Morpheus", list, "A1")).toBe(false);
    expect(isAboveLevel(atRank(CEFR_RANK_CUTOFF.C2 + 1).toUpperCase(), ranked, "A1")).toBe(false);
    expect(isAboveLevel("1999", list, "A1")).toBe(false);
  });

  it("cutoffs grow with the level", () => {
    const cutoffs = Object.values(CEFR_RANK_CUTOFF);
    expect(cutoffs).toEqual([...cutoffs].sort((a, b) => a - b));
  });
});

describe("bundled English list (data/en)", () => {
  const bundled = parseFrequencyList(
    readFileSync(new URL("../../../data/en/frequency-25k.txt", import.meta.url), "utf8"),
  );

  it("has 25k words with everyday words easy and rare ones highlighted at A2", () => {
    expect(bundled.size).toBe(25_000);
    expect(isAboveLevel("wake", bundled, "A2")).toBe(false);
    expect(isAboveLevel("Neo", bundled, "A1")).toBe(false);
    expect(isAboveLevel("don't", bundled, "A1")).toBe(false);
    expect(isAboveLevel("relieve", bundled, "A2")).toBe(true);
  });
});

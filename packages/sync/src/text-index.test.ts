import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import {
  buildTextIndex,
  lookupWord,
  MAX_CUE_CHARS,
  MAX_TRACK_TOKENS,
  MAX_WORD_BITS,
  wordBits,
} from "./text-index";

const cue = (startMs: number, endMs: number, text: string): Cue => ({
  id: String(startMs),
  startMs,
  endMs,
  text,
});

describe("buildTextIndex", () => {
  const index = buildTextIndex([
    cue(5_000, 7_000, "[door slams] The lighthouse keeper"),
    cue(1_000, 3_000, "The keeper — climbed the stairs."),
  ]);

  it("orders words by film time and keeps their cue index", () => {
    const words = [...index.wordOf].map((id) => index.vocab[id]);
    expect(words).toEqual([
      "the",
      "keeper",
      "climbed",
      "the",
      "stairs",
      "the",
      "lighthouse",
      "keeper",
    ]);
    expect([...index.cueOf]).toEqual([1, 1, 1, 1, 1, 0, 0, 0]);
    const times = [...index.timeOf];
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBeGreaterThan(1_000);
    expect(times.at(-1)).toBeLessThan(7_000);
  });

  it("weighs a word by how rarely a random window holds it", () => {
    const id = (w: string) => index.ids.get(w) ?? -1;
    expect(index.postings[id("the")]?.length).toBe(3);
    expect(wordBits(1, 2_000)).toBeCloseTo(-Math.log2(32 / 2_000));
    expect(wordBits(1, 10_000_000)).toBe(MAX_WORD_BITS);
    expect(wordBits(500, 10_000)).toBe(0);
  });

  it("finds a heard word with one typo only when both are ≥ 5 letters", () => {
    const word = (ids: number[]) => ids.map((i) => index.vocab[i]);
    expect(word(lookupWord(index, "lighthouses"))).toEqual(["lighthouse"]);
    expect(word(lookupWord(index, "climed"))).toEqual(["climbed"]);
    expect(word(lookupWord(index, "stair"))).toEqual(["stairs"]);
    expect(lookupWord(index, "thy")).toEqual([]);
    expect(word(lookupWord(index, "the"))).toEqual(["the"]);
  });

  it("is linear on a hostile track (long words, many near-twins)", () => {
    const twins = Array.from(
      { length: 2_000 },
      (_, i) => `abcde${String.fromCharCode(97 + (i % 26))}${i}`,
    );
    const big = buildTextIndex([cue(0, 1_000, `${"x".repeat(10_000)} ${twins.join(" ")}`)]);
    expect(Math.max(...big.vocab.map((w) => w.length))).toBeLessThanOrEqual(40);
    expect(lookupWord(big, "abcdea").length).toBeLessThanOrEqual(8);
  });

  it("indexes at most MAX_TRACK_TOKENS words of an untrusted track", () => {
    const text = "aa ".repeat(300);
    const crammed = buildTextIndex(
      Array.from({ length: 1_000 }, (_, i) => cue(i * 1_000, i * 1_000 + 900, text)),
    );
    expect(crammed.wordOf.length).toBe(MAX_TRACK_TOKENS);
  });

  it("reads at most MAX_CUE_CHARS of one cue (an untrusted cue may be huge)", () => {
    const huge = `${"word ".repeat(MAX_CUE_CHARS / 5)}zebra`;
    const index = buildTextIndex([cue(0, 1_000, huge), cue(2_000, 3_000, "okapi")]);
    expect(lookupWord(index, "zebra")).toEqual([]);
    expect(lookupWord(index, "okapi").length).toBe(1);
  });
});

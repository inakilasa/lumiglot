import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { buildTextIndex } from "./text-index";
import { type HeardWord, searchText } from "./text-search";

// Our own made-up dialogue, one line every 3 s, over ~10 min; line 7 is said twice.
const LINES = [
  "the harbour master counted the fishing boats twice",
  "nobody believed the story about the silver compass",
  "we should leave before the tide turns",
  "my grandmother kept bees behind the chapel",
  "bring the lantern and the blue blanket",
  "the bakery on the corner burned down last winter",
  "I told you already I am not coming",
  "a stranger asked for directions to the observatory",
  "the orchestra rehearsed until midnight",
  "pass me the salt please",
];
const filler = (i: number) => `line number ${i} says nothing special at all`;
const cues: Cue[] = Array.from({ length: 200 }, (_, i) => {
  const text = i === 20 ? LINES[6] : i < 10 ? LINES[i] : i === 150 ? LINES[6] : filler(i);
  return { id: String(i), startMs: i * 3_000, endMs: i * 3_000 + 2_500, text: text ?? "" };
});
const index = buildTextIndex(cues);
const range = { searchFromMs: 0, searchToMs: 700_000, count: 5 };

/** Words of `text` heard evenly over the last `windowMs`. */
const heard = (text: string, windowMs: number): HeardWord[] => {
  const words = text.split(" ");
  return words.map((word, i) => ({ word, beforeEndMs: windowMs * (1 - (i + 0.5) / words.length) }));
};

describe("searchText", () => {
  it("finds where two lines were said, end time within a second", () => {
    const found = searchText(index, heard(`${LINES[3]} ${LINES[4]}`, 6_000), 6_000, range);
    expect(found[0]?.mediaEndMs).toBeGreaterThan(14_500 - 1_000);
    expect(found[0]?.mediaEndMs).toBeLessThan(14_500 + 1_000);
    expect(found[0]?.matches.map((m) => m.cue)).toContain(4);
    expect((found[0]?.bits ?? 0) - (found[1]?.bits ?? 0)).toBeGreaterThan(20);
  });

  it("tolerates misheard, missing and extra words", () => {
    const text = "the harbor master counted fishing bolts twice uh nobody believe the story";
    const found = searchText(index, heard(text, 6_000), 6_000, range);
    expect(Math.abs((found[0]?.mediaEndMs ?? 0) - 5_500)).toBeLessThan(1_500);
  });

  it("a repeated line scores alike everywhere it is said", () => {
    const found = searchText(index, heard(LINES[6] ?? "", 3_000), 3_000, range);
    const ends = found.slice(0, 3).map((c) => Math.round(c.mediaEndMs / 3_000));
    expect(ends.sort((a, b) => a - b)).toEqual([7, 21, 151]);
    expect(found[0]?.bits).toBeCloseTo(found[2]?.bits ?? 0, 5);
  });

  it("common words alone prove nothing", () => {
    const found = searchText(index, heard("the line number says the at all", 3_000), 3_000, range);
    expect(Math.max(0, ...found.map((c) => c.bits))).toBeLessThan(3);
  });

  it("stays fast on hostile input (long transcript, 6 h range)", () => {
    const words = Array.from({ length: 5_000 }, (_, i) => `w${i % 97} the`).join(" ");
    const started = performance.now();
    searchText(index, heard(words, 30_000), 30_000, { ...range, searchToMs: 6 * 3_600_000 });
    expect(performance.now() - started).toBeLessThan(500);
    expect(searchText(index, [], 3_000, range)).toEqual([]);
    expect(searchText(index, heard("observatory", 3_000), 0, range)).toEqual([]);
  });

  it("stays fast on a hostile track that crams thousands of words into one instant", () => {
    const words = Array.from({ length: 160 }, (_, k) => `w${k % 300}x`).join(" ");
    const crammed = buildTextIndex(
      Array.from({ length: 5_000 }, (_, i) => ({
        id: `${i}`,
        startMs: 1_000,
        endMs: 2_000,
        text: words,
      })),
    );
    const started = performance.now();
    searchText(crammed, heard(words, 3_000).slice(0, 64), 3_000, range);
    expect(performance.now() - started).toBeLessThan(200);
  });
});

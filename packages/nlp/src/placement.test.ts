import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { englishPack } from "./en/pack";
import { parseFrequencyList } from "./frequency";
import {
  buildPlacementItems,
  PLACEMENT_PSEUDO_WORDS,
  PLACEMENT_REAL_WORDS,
  PSEUDO_WORDS,
  scorePlacement,
} from "./placement";

const text = readFileSync(new URL("../../../data/en/frequency-25k.txt", import.meta.url), "utf8");
const list = parseFrequencyList(text);
const words = [...list.keys()];
const pack = englishPack(list);
const items = buildPlacementItems(pack, words, 7);
const knowsRankBelow = (limit: number) =>
  items.map((item) => (item.rank === undefined ? false : item.rank <= limit));

describe("buildPlacementItems", () => {
  it("mixes real words from across the list with made-up ones", () => {
    const real = items.filter((item) => item.rank !== undefined);
    expect(real.length).toBeGreaterThanOrEqual(PLACEMENT_REAL_WORDS - 2);
    expect(items.length - real.length).toBe(PLACEMENT_PSEUDO_WORDS);
    expect(Math.min(...real.map((i) => i.rank ?? 0))).toBeLessThan(400);
    expect(Math.max(...real.map((i) => i.rank ?? 0))).toBeGreaterThan(10_000);
    expect(new Set(items.map((i) => i.word)).size).toBe(items.length);
  });

  it("is reproducible from the seed and varies with it", () => {
    expect(buildPlacementItems(pack, words, 7)).toEqual(items);
    expect(buildPlacementItems(pack, words, 8)).not.toEqual(items);
  });

  it("never offers a made-up word that is in the frequency list", () => {
    for (const word of PSEUDO_WORDS) expect(list.has(word)).toBe(false);
  });
});

describe("scorePlacement", () => {
  it("knowing nothing is A1; knowing everything is C2", () => {
    expect(
      scorePlacement(
        items,
        items.map(() => false),
      ).level,
    ).toBe("A1");
    const all = scorePlacement(
      items,
      items.map((i) => i.rank !== undefined),
    );
    expect(all.level).toBe("C2");
    expect(all.falseClaimRate).toBe(0);
  });

  it("orders levels by how far down the list the learner knows", () => {
    const order = ["A1", "A2", "B1", "B2", "C1", "C2"];
    const levels = [500, 2_000, 4_000, 7_000, 12_000, 25_000].map((limit) =>
      order.indexOf(scorePlacement(items, knowsRankBelow(limit)).level),
    );
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(levels[0]).toBeLessThan(levels[5] ?? 0);
  });

  it("lowers the estimate when the learner claims made-up words", () => {
    const honest = scorePlacement(items, knowsRankBelow(25_000));
    const everything = scorePlacement(
      items,
      items.map(() => true),
    );
    expect(everything.falseClaimRate).toBe(1);
    expect(everything.knownRank).toBe(0);
    expect(everything.knownRank).toBeLessThan(honest.knownRank);
  });
});

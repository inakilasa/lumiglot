import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFrequencyList, wordRank } from "../frequency";
import { PRIORITY_CATEGORIES } from "../pack";
import { englishPack } from "./pack";

const list = parseFrequencyList(
  readFileSync(new URL("../../../../data/en/frequency-25k.txt", import.meta.url), "utf8"),
);
const bundled = englishPack(list);

describe("englishPack", () => {
  it("tokenizes and lemmatizes a subtitle line", () => {
    const tokens = bundled.tokenize("She went running, didn't she?");
    expect(tokens.map((t) => t.text)).toEqual(["She", "went", "running", "didn't", "she"]);
    expect(tokens.map((t) => bundled.lemma(t))).toEqual(["she", "go", "run", "do", "she"]);
  });

  it("ranks a lemma by its most frequent form", () => {
    const pack = englishPack(parseFrequencyList("went\nthe\nmice\ngo\nmouse\n"));
    expect(pack.frequencyRank("go")).toBe(1);
    expect(pack.frequencyRank("mouse")).toBe(3);
    expect(pack.frequencyRank("the")).toBe(2);
  });

  it("gives no rank to unlisted lemmas or to forms that have a lemma", () => {
    const pack = englishPack(parseFrequencyList("walking\nwalk\n"));
    expect(pack.frequencyRank("blork")).toBeUndefined();
    expect(pack.frequencyRank("walking")).toBeUndefined();
    expect(pack.frequencyRank("walk")).toBe(1);
  });

  it("ranks a bundled lemma by a form that beats it", () => {
    expect(wordRank("is", list)).toBeLessThan(wordRank("be", list) ?? Infinity);
    expect(bundled.frequencyRank("be")).toBe(wordRank("is", list));
  });

  it("finds expressions and offers every priority category", () => {
    expect(bundled.findMwes(bundled.tokenize("Turn it off.")).map((m) => m.canonical)).toEqual([
      "turn off",
    ]);
    expect(bundled.iso).toBe("en");
    expect(bundled.categories).toEqual(PRIORITY_CATEGORIES);
  });
});

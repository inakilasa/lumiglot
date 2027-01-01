import { describe, expect, it } from "vitest";
import { englishPack } from "./en/pack";
import { parseFrequencyList } from "./frequency";
import { checkPack } from "./pack-contract";

const LINES = ["She went running, didn't she?", "Turn it off.", ""];
const english = englishPack(parseFrequencyList("the\ngo\nrun\nturn\noff\n"));

describe("checkPack", () => {
  it("accepts the English pack", () => {
    expect(checkPack(english, LINES)).toEqual([]);
  });

  it("says what is wrong in a broken pack", () => {
    const broken = {
      ...english,
      iso: "EN",
      lemma: () => "",
      frequencyRank: () => 0,
      findMwes: () => [
        { start: 2, end: 99, canonical: "x y", parts: [2], category: "idiom" as const },
      ],
      tokenize: () => [{ text: "zzz", normal: "zzz", index: 0 }],
    };
    const problems = checkPack(broken, ["Turn it off."]);
    expect(problems).toEqual([
      'iso "EN" must be two lower-case letters',
      '"zzz": index 0 does not point at the word in "Turn it off."',
      '"zzz": empty lemma',
      '"": rank 0 must be a whole number from 1',
      'expression "x y" lies outside the 1 tokens of "Turn it off."',
    ]);
  });
});

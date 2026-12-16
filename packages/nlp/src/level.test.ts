import { describe, expect, it } from "vitest";
import { englishPack } from "./en/pack";
import { isAboveLevel, parseFrequencyList } from "./frequency";
import { isAboveLevelByLemma } from "./level";

const fillers = Array.from({ length: 800 }, (_, i) => `filler${"x".repeat(i % 5)}${i}`);
const words = ["rabbit", "don", ...fillers, "rabbits"];
const list = parseFrequencyList(words.join("\n"));
const pack = englishPack(list);

describe("isAboveLevelByLemma", () => {
  it("ranks a form by its lemma, so an inflected form is as known as its base", () => {
    // the form "rabbits" is past the A1 cutoff, its lemma "rabbit" is not
    expect(isAboveLevel("rabbits", list, "A1")).toBe(true);
    expect(isAboveLevelByLemma("rabbits", pack, "A1")).toBe(false);
  });

  it("highlights unlisted words, skips names and non-words", () => {
    expect(isAboveLevelByLemma("eradicate", pack, "C2")).toBe(true);
    expect(isAboveLevelByLemma("Eradicate", pack, "C2")).toBe(false);
    expect(isAboveLevelByLemma("123", pack, "A1")).toBe(false);
  });

  it("looks contractions up by their stem", () => {
    expect(isAboveLevelByLemma("don't", pack, "A1")).toBe(false);
    expect(isAboveLevelByLemma("don’t", pack, "A1")).toBe(false);
  });
});

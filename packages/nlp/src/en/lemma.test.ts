import { readFileSync } from "node:fs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseFrequencyList } from "../frequency";
import { lemmatizeEn } from "./lemma";
import { LEMMA_PAIRS } from "./lemma.fixture";

const list = parseFrequencyList(
  readFileSync(new URL("../../../../data/en/frequency-25k.txt", import.meta.url), "utf8"),
);
const isKnown = (word: string) => list.has(word);
const tiny =
  (...words: string[]) =>
  (word: string) =>
    words.includes(word);

describe("lemmatizeEn with the bundled frequency list", () => {
  it("gets ≥ 95% of the hand-written pairs right", () => {
    const wrong = LEMMA_PAIRS.filter(([word, lemma]) => lemmatizeEn(word, isKnown) !== lemma).map(
      ([word, lemma]) => `${word}→${lemmatizeEn(word, isKnown)} (want ${lemma})`,
    );
    expect(LEMMA_PAIRS.length).toBeGreaterThanOrEqual(150);
    expect(wrong.length / LEMMA_PAIRS.length, wrong.join(", ")).toBeLessThanOrEqual(0.05);
  });
});

describe("lemmatizeEn rules", () => {
  it("only accepts guesses the dictionary knows", () => {
    expect(lemmatizeEn("blorking", tiny())).toBe("blorking");
    expect(lemmatizeEn("blorking", tiny("blork"))).toBe("blork");
    expect(lemmatizeEn("blorking", tiny("blorke"))).toBe("blorke");
  });

  it("prefers the e-form after a short syllable and undoubles consonants", () => {
    expect(lemmatizeEn("hoping", tiny("hop", "hope"))).toBe("hope");
    expect(lemmatizeEn("hopping", tiny("hop", "hope"))).toBe("hop");
    expect(lemmatizeEn("calling", tiny("cal", "call"))).toBe("call");
    expect(lemmatizeEn("quoting", tiny("quot", "quote"))).toBe("quote");
  });

  it("rejects guesses that are too short or have no vowel", () => {
    expect(lemmatizeEn("using", tiny("us", "use"))).toBe("use");
    expect(lemmatizeEn("thing", tiny("th", "the"))).toBe("thing");
  });

  it("strips -er/-est only to reach a known adjective", () => {
    expect(lemmatizeEn("bigger", tiny())).toBe("big");
    expect(lemmatizeEn("killer", tiny("kill"))).toBe("killer");
  });

  it("handles clitics before rules, including curly apostrophes", () => {
    expect(lemmatizeEn("Doesn’t", tiny())).toBe("do");
    expect(lemmatizeEn("teachers'", tiny("teacher"))).toBe("teacher");
    expect(lemmatizeEn("won't", tiny())).toBe("will");
  });

  it("takes a possessive host as written and strips one clitic layer only", () => {
    expect(lemmatizeEn("James's", tiny("jam", "james"))).toBe("james");
    expect(lemmatizeEn("it's's", tiny())).toBe("it's");
  });

  it("returns overlong crafted words normalised without lemmatising them", () => {
    const crafted = `x${"’s".repeat(30_000)}`;
    expect(lemmatizeEn(crafted, isKnown)).toBe(crafted.replaceAll("’", "'"));
  });

  it("never throws and returns a non-empty lowercase string for any word", async () => {
    await fc.assert(
      fc.property(fc.string({ minLength: 1 }), (word) => {
        const lemma = lemmatizeEn(word, isKnown);
        return lemma.length > 0 && lemma === lemma.toLowerCase();
      }),
    );
  });
});

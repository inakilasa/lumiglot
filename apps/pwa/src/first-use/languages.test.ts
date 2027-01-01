import { describe, expect, it } from "vitest";
import { nativeAfterTarget, nativeOffersFor, TARGET_OFFERS } from "./languages";

describe("languages offered in the first use", () => {
  it("offers to learn only the languages with words of their own", () => {
    expect(TARGET_OFFERS.map((o) => o.code)).toEqual(["en", "fr", "it", "es"]);
    expect(TARGET_OFFERS.every((o) => o.limit === null)).toBe(true);
  });

  it("keeps the languages that cannot be learnt as my language", () => {
    const codes = nativeOffersFor("en").map((o) => o.code);
    expect(codes).toEqual(expect.arrayContaining(["es", "de", "pt"]));
  });

  it("gives the dictionary to who reads its language: Spanish, or English to learn Spanish", () => {
    const withDictionary = (target: string) =>
      nativeOffersFor(target)
        .filter((o) => o.limit === null)
        .map((o) => o.code);
    expect(withDictionary("fr")).toEqual(["es"]);
    expect(withDictionary("es")).toEqual(["en"]);
  });

  it("never offers the language being learnt as my language", () => {
    expect(nativeOffersFor("en").map((o) => o.code)).not.toContain("en");
  });

  it("swaps my language when I start learning it, and keeps it otherwise", () => {
    expect(nativeAfterTarget("es", "es", "en")).toBe("en");
    expect(nativeAfterTarget("es", "fr", "en")).toBe("es");
    expect(nativeAfterTarget("en", "en", "xx")).not.toBe("en");
  });
});

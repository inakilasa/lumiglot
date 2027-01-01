import { describe, expect, it } from "vitest";
import { NATIVE_OFFERS, nativeAfterTarget, nativeOffersFor, TARGET_OFFERS } from "./languages";

describe("languages offered in the first use", () => {
  it("offers to learn only the languages with words of their own", () => {
    expect(TARGET_OFFERS.map((o) => o.code)).toEqual(["en", "fr", "it"]);
    expect(TARGET_OFFERS.every((o) => o.limit === null)).toBe(true);
  });

  it("keeps the languages that cannot be learnt as my language", () => {
    const codes = NATIVE_OFFERS.map((o) => o.code);
    expect(codes).toEqual(expect.arrayContaining(["es", "de", "pt"]));
  });

  it("gives the dictionary only to Spanish speakers", () => {
    expect(NATIVE_OFFERS.find((o) => o.code === "es")?.limit).toBeNull();
    expect(NATIVE_OFFERS.find((o) => o.code === "fr")?.limit).toBe("firstUse.native.limited");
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

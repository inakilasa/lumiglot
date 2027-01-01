import { describe, expect, it } from "vitest";
import {
  hasLevelTest,
  NATIVE_OFFERS,
  nativeAfterTarget,
  nativeOffersFor,
  TARGET_OFFERS,
} from "./languages";

describe("languages offered in the first use", () => {
  it("offers English, French and Italian to learn without limits and says the others are limited", () => {
    const full = ["en", "fr", "it"];
    for (const offer of TARGET_OFFERS.filter((o) => full.includes(o.code)))
      expect(offer.limit).toBeNull();
    for (const offer of TARGET_OFFERS.filter((o) => !full.includes(o.code)))
      expect(offer.limit).toBe("firstUse.target.limited");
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

  it("offers the level test only for languages with words", () => {
    expect(hasLevelTest("en")).toBe(true);
    expect(hasLevelTest("fr")).toBe(true);
    expect(hasLevelTest("it")).toBe(true);
    expect(hasLevelTest("de")).toBe(false);
  });
});

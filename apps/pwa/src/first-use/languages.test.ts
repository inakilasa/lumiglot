import { describe, expect, it } from "vitest";
import { hasLevelTest, NATIVE_OFFERS, nativeOffersFor, TARGET_OFFERS } from "./languages";

describe("languages offered in the first use", () => {
  it("offers English to learn without limits and says the others are limited", () => {
    expect(TARGET_OFFERS.find((o) => o.code === "en")?.limit).toBeNull();
    for (const offer of TARGET_OFFERS.filter((o) => o.code !== "en"))
      expect(offer.limit).toBe("firstUse.target.limited");
  });

  it("gives the dictionary only to Spanish speakers", () => {
    expect(NATIVE_OFFERS.find((o) => o.code === "es")?.limit).toBeNull();
    expect(NATIVE_OFFERS.find((o) => o.code === "fr")?.limit).toBe("firstUse.native.limited");
  });

  it("never offers the language being learnt as my language", () => {
    expect(nativeOffersFor("en").map((o) => o.code)).not.toContain("en");
  });

  it("offers the level test only for English", () => {
    expect(hasLevelTest("en")).toBe(true);
    expect(hasLevelTest("fr")).toBe(false);
  });
});

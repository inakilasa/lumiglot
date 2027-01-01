import { describe, expect, it } from "vitest";
import { changeLevel, levelFor, switchTarget } from "./level";
import { defaultProfile } from "./profile";

const english = { ...defaultProfile("es"), cefr: "B2" as const };

describe("a level for each language", () => {
  it("starts a new language from the bottom and gives the old level back", () => {
    const french = { ...english, ...switchTarget(english, "fr") };
    expect(french).toMatchObject({ targetLang: "fr", nativeLang: "es", cefr: "A1" });
    expect(levelFor(french, "en-GB")).toBe("B2");
    const grown = { ...french, cefr: "A2" as const };
    const back = { ...grown, ...switchTarget(grown, "en") };
    expect(back.cefr).toBe("B2");
    expect(levelFor(back, "fr")).toBe("A2");
  });

  it("uses the only level known for a language never studied", () => {
    expect(levelFor(english, "fr")).toBe("B2");
  });

  it("changes the level of the film's language, not of the one being learnt", () => {
    expect(changeLevel(english, "en", "C1")).toEqual({ cefr: "C1" });
    expect(changeLevel(english, "fr-CA", "A2")).toEqual({ levels: { fr: "A2" } });
  });
});

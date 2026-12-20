import { describe, expect, it } from "vitest";
import { englishPack } from "./en/pack";
import type { CefrLevel } from "./frequency";
import { parseFrequencyList } from "./frequency";
import { autoNativeMode, lineHasHardWords } from "./native-mode";

describe("autoNativeMode", () => {
  it("gets stricter as the level rises", () => {
    expect(
      (["A1", "A2", "B1", "B2", "C1", "C2"] as CefrLevel[]).map((l) => autoNativeMode(l)),
    ).toEqual(["always", "always", "blur", "blur", "hidden", "hidden"]);
  });

  it("is one step stricter for a line without hard words, never beyond hidden", () => {
    expect(autoNativeMode("A1", false)).toBe("blur");
    expect(autoNativeMode("B2", false)).toBe("hidden");
    expect(autoNativeMode("C1", false)).toBe("hidden");
  });

  it("keeps the level's mode when hard words are present or unknown", () => {
    expect(autoNativeMode("B1", true)).toBe("blur");
    expect(autoNativeMode("B1", undefined)).toBe("blur");
  });
});

describe("lineHasHardWords", () => {
  const pack = englishPack(parseFrequencyList("the\nis\nbig\nserendipity\n"));
  it("detects words rarer than the level", () => {
    expect(lineHasHardWords("the big ephemeral thing", pack, "A1")).toBe(true);
    expect(lineHasHardWords("the big is", pack, "A1")).toBe(false);
  });

  it("treats unlisted words as hard but skips capitalised ones (names)", () => {
    expect(lineHasHardWords("the zzyzx", pack, "C2")).toBe(true);
    expect(lineHasHardWords("Zzyzx is big", pack, "A1")).toBe(false);
  });
});

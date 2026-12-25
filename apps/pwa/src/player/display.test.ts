import { profileSchema } from "@lumiglot/core";
import { modeLayers } from "@lumiglot/nlp";
import { describe, expect, it } from "vitest";
import { defaultProfile } from "../data/profile";
import { displayWithDefaults } from "./DisplayPrefs";

const legacyOf = (display: Parameters<typeof displayWithDefaults>[0]) => {
  const d = displayWithDefaults(display);
  return { nativeLineOff: d.nativeMode === "off", highlight: d.highlight };
};

describe("display settings", () => {
  it("turns highlighting and the previous line on when a profile predates them", () => {
    const old = { ...defaultProfile("es"), display: { bilingual: false, fontScale: 1.5 } };
    const parsed = profileSchema.parse(old);
    expect(displayWithDefaults(parsed.display)).toEqual({
      bilingual: false,
      fontScale: 1.5,
      highlight: true,
      previousLine: true,
      nativeMode: "auto",
      blind: false,
    });
  });

  it("never turns the black view on from a stored profile", () => {
    const stored = { ...defaultProfile("es").display, focus: true };
    const parsed = profileSchema.parse({ ...defaultProfile("es"), display: stored });
    expect(parsed.display.focus).toBe(true); // old profiles and backups still load
    expect(displayWithDefaults(parsed.display)).not.toHaveProperty("focus");
  });

  it("keeps the size within the slider's range", () => {
    const display = { bilingual: false, fontScale: 3 };
    expect(displayWithDefaults(display).fontScale).toBe(2);
    expect(displayWithDefaults({ ...display, fontScale: 0.5 }).fontScale).toBe(0.75);
  });

  it("keeps choices the learner made", () => {
    const display = {
      bilingual: false,
      fontScale: 1,
      highlight: false,
      previousLine: false,
      nativeMode: "blur" as const,
      blind: false,
    };
    expect(displayWithDefaults(display)).toEqual(display);
  });

  it("accepts only known native-line modes", () => {
    const base = defaultProfile("es");
    const withMode = (nativeMode: string) => ({
      ...base,
      display: { ...base.display, nativeMode },
    });
    expect(profileSchema.safeParse(withMode("hidden")).success).toBe(true);
    expect(profileSchema.safeParse(withMode("sideways")).success).toBe(false);
  });

  describe("subtitle mode (M7c-T1)", () => {
    const base = defaultProfile("es");
    const withDisplay = (display: Record<string, unknown>) =>
      profileSchema.safeParse({ ...base, display: { ...base.display, ...display } });

    it("leaves old profiles without a mode, so they keep what they had", () => {
      const parsed = profileSchema.parse({ ...base, display: { bilingual: false, fontScale: 1 } });
      expect(displayWithDefaults(parsed.display).subtitleMode).toBeUndefined();
      expect(modeLayers(parsed.display.subtitleMode, legacyOf(parsed.display))).toEqual({
        nativeLine: true,
        wordGlosses: true,
      });
    });

    it("keeps a stored mode and accepts only the three known ones", () => {
      for (const mode of ["original", "native", "hardWords"]) {
        const parsed = withDisplay({ subtitleMode: mode });
        expect(parsed.success && displayWithDefaults(parsed.data.display).subtitleMode).toBe(mode);
      }
      expect(withDisplay({ subtitleMode: "everything" }).success).toBe(false);
    });
  });
});

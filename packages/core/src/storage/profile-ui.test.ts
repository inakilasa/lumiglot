import { describe, expect, it } from "vitest";
import { legacyProfileSchema } from "./legacy-profile-schema.fixture";
import { profileSchema } from "./schema";

const base = {
  id: "me",
  targetLang: "en",
  nativeLang: "es",
  cefr: "B1",
  priorities: [],
  display: { bilingual: false, fontScale: 1 },
} as const;

describe("profile.ui (redesign)", () => {
  it("is optional: profiles from before the redesign stay valid", () => {
    expect(profileSchema.safeParse(base).success).toBe(true);
  });

  it("accepts the interface mode and the one-time flags", () => {
    const ui = { mode: "advanced", modeNoticeSeen: true, onboarded: true };
    expect(profileSchema.parse({ ...base, ui }).ui).toEqual(ui);
    expect(profileSchema.safeParse({ ...base, ui: { mode: "expert" } }).success).toBe(false);
  });

  it("a redesigned record still opens in the version before the redesign", () => {
    const written = profileSchema.parse({
      ...base,
      display: { ...base.display, previousLine: false },
      ui: { mode: "simple", onboarded: true },
    });
    const opened = legacyProfileSchema.safeParse(written);
    expect(opened.success).toBe(true);
    // The old version keeps everything it knows and drops only the new key.
    expect(opened.data).toEqual({ ...base, display: { ...base.display, previousLine: false } });
  });

  it("the old version saving the record back loses only `ui`, and the new one still reads it", () => {
    const old = legacyProfileSchema.parse({ ...base, ui: { mode: "advanced" } });
    expect(profileSchema.safeParse(old).success).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { profileSchema } from "./schema";

const base = {
  id: "p",
  targetLang: "en",
  nativeLang: "es",
  cefr: "B1",
  priorities: [],
};

describe("profile display.nativeMode", () => {
  it("accepts profiles that predate it", () => {
    expect(
      profileSchema.safeParse({ ...base, display: { bilingual: false, fontScale: 1 } }).success,
    ).toBe(true);
  });

  it("accepts auto and rejects unknown values", () => {
    const display = (nativeMode: string) => ({
      ...base,
      display: { bilingual: false, fontScale: 1, nativeMode },
    });
    expect(profileSchema.safeParse(display("auto")).success).toBe(true);
    expect(profileSchema.safeParse(display("sometimes")).success).toBe(false);
  });
});

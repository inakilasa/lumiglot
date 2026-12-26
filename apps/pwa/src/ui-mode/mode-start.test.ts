import type { Profile } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { uiStart } from "./mode-start";

const profile = (ui?: Profile["ui"]): Profile => ({
  id: "me",
  targetLang: "en",
  nativeLang: "es",
  cefr: "B1",
  priorities: [],
  display: { bilingual: false, fontScale: 1 },
  ...(ui ? { ui } : {}),
});
const nothing = { hasProfile: false, hasOtherData: false };

describe("starting mode", () => {
  it("a new person starts in simple with the first use", () => {
    const start = uiStart(profile(), nothing);
    expect(start).toMatchObject({ mode: "simple", firstUse: true, showNotice: false });
    expect(start.persist).toEqual({ mode: "simple", onboarded: false });
  });

  it("someone with a stored profile from before starts in advanced, told once", () => {
    const start = uiStart(profile(), { hasProfile: true, hasOtherData: false });
    expect(start).toMatchObject({ mode: "advanced", firstUse: false, showNotice: true });
    expect(start.persist).toEqual({ mode: "advanced", modeNoticeSeen: false, onboarded: true });
  });

  it("someone with saved words or history but no profile also starts in advanced", () => {
    expect(uiStart(profile(), { hasProfile: false, hasOtherData: true }).mode).toBe("advanced");
  });

  it("a stored choice wins and is not stored again", () => {
    const start = uiStart(profile({ mode: "simple", onboarded: true }), {
      hasProfile: true,
      hasOtherData: true,
    });
    expect(start).toEqual({ mode: "simple", showNotice: false, firstUse: false });
  });

  it("the notice shows until it is seen", () => {
    const facts = { hasProfile: true, hasOtherData: true };
    const seen = { mode: "advanced", onboarded: true, modeNoticeSeen: true } as const;
    expect(uiStart(profile({ ...seen, modeNoticeSeen: false }), facts).showNotice).toBe(true);
    expect(uiStart(profile(seen), facts).showNotice).toBe(false);
  });

  it("a first use left half way is offered again", () => {
    expect(uiStart(profile({ mode: "simple", onboarded: false }), nothing).firstUse).toBe(true);
  });
});

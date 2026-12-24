import type { Profile } from "@lumiglot/core";
import { modeLayers } from "@lumiglot/nlp";

const base = (lang: string) => lang.split("-")[0]?.toLowerCase() ?? "";

/**
 * The learner's-language track is searched only when something would show it: a native language
 * that differs from the study language, and a mode that has a native line (the stored one, or
 * the older "native line unless switched off" default).
 */
export function needsNativeTrack(profile: Profile, studyLang: string): boolean {
  if (!profile.nativeLang || base(profile.nativeLang) === base(studyLang)) return false;
  const { display } = profile;
  const legacy = {
    nativeLineOff: display.nativeMode === "off",
    highlight: display.highlight ?? true,
  };
  return modeLayers(display.subtitleMode, legacy).nativeLine;
}

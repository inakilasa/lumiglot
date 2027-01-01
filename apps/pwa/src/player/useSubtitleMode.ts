import type { Profile } from "@lumiglot/core";
import {
  effectiveMode,
  type ModeLayers,
  type ModeNotice,
  modeLayers,
  modeNotice,
  type SubtitleMode,
} from "@lumiglot/nlp";
import { useState } from "react";
import type { ProfilePatch } from "../data/profile";
import { type DictionaryState, useDictionary } from "../dictionary/useDictionary";
import { displayWithDefaults } from "./DisplayPrefs";

export interface SubtitleModeState {
  layers: ModeLayers;
  mode: SubtitleMode;
  notice: ModeNotice;
  dictionary: DictionaryState;
  pick: (mode: SubtitleMode) => void;
  retry: () => void;
}

const legacyOf = (display: ReturnType<typeof displayWithDefaults>) => ({
  nativeLineOff: display.nativeMode === "off",
  highlight: display.highlight,
});

/** The mode the picker shows as chosen. */
export function chosenMode(profile: Profile, hasNative: boolean): SubtitleMode {
  const display = displayWithDefaults(profile.display);
  return effectiveMode(display.subtitleMode, legacyOf(display), hasNative);
}

/** The learner's subtitle mode, what it needs, and what is missing for it (M7c-T1). */
export function useSubtitleMode(
  profile: Profile,
  lang: string,
  hasNative: boolean,
  onProfile: (patch: ProfilePatch) => void,
): SubtitleModeState {
  const display = displayWithDefaults(profile.display);
  const [attempt, setAttempt] = useState(0);
  const dictionary = useDictionary(lang, attempt);
  const legacy = legacyOf(display);
  const layers = modeLayers(display.subtitleMode, legacy);
  // Users who never picked a mode keep what they had, so nothing is reported as missing for them.
  const notice =
    display.subtitleMode === undefined
      ? null
      : modeNotice(layers, {
          hasNativeTrack: hasNative,
          dictionary: dictionary.status,
          learnerLang: profile.nativeLang,
          studyLang: lang,
        });
  const pick = (subtitleMode: SubtitleMode) => {
    if (display.subtitleMode === subtitleMode) return;
    // Asking for both lines at once means readable at every level (never blurred or hidden by
    // "auto", never the old "off"). Display can still change it afterwards; that choice is kept
    // because picking the mode that is already stored returns above.
    const nativeMode = subtitleMode === "native" ? "always" : display.nativeMode;
    onProfile({ display: { ...display, subtitleMode, nativeMode } });
  };
  return {
    layers,
    mode: chosenMode(profile, hasNative),
    notice,
    dictionary,
    pick,
    retry: () => setAttempt((n) => n + 1),
  };
}

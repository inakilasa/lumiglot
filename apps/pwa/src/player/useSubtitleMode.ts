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
  const legacy = { nativeLineOff: display.nativeMode === "off", highlight: display.highlight };
  const layers = modeLayers(display.subtitleMode, legacy);
  // Users who never picked a mode keep what they had, so nothing is reported as missing for them.
  const notice =
    display.subtitleMode === undefined
      ? null
      : modeNotice(layers, {
          hasNativeTrack: hasNative,
          dictionary: dictionary.status,
          learnerLang: profile.nativeLang,
        });
  const pick = (subtitleMode: SubtitleMode) => {
    if (display.subtitleMode === subtitleMode) return;
    // The old "off" would hide the line the learner has just asked for.
    const nativeMode =
      subtitleMode === "native" && display.nativeMode === "off" ? "auto" : display.nativeMode;
    onProfile({ display: { ...display, subtitleMode, nativeMode } });
  };
  return {
    layers,
    mode: effectiveMode(display.subtitleMode, legacy, hasNative),
    notice,
    dictionary,
    pick,
    retry: () => setAttempt((n) => n + 1),
  };
}

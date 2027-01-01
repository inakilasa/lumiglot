import type { Cue } from "@lumiglot/core";
import {
  type AutoNativeMode,
  autoNativeMode,
  type CefrLevel,
  type FrequencyList,
  isAboveLevelByLemma,
  type LanguagePack,
  lineHasHardWords,
} from "@lumiglot/nlp";
import { useCallback } from "react";
import { useLanguagePack } from "./useLanguagePack";

export interface HardWords {
  frequency: FrequencyList | null;
  pack: LanguagePack | null;
  isHard: (word: string) => boolean;
  autoMode: (cue: Cue) => AutoNativeMode;
}

/** What "hard for this learner" means in a language: the same rule in the player and on a screen. */
export function useHardWords(lang: string, level: CefrLevel): HardWords {
  const loaded = useLanguagePack(lang);
  const pack = loaded?.pack ?? null;
  const isHard = useCallback(
    (word: string) => pack !== null && isAboveLevelByLemma(word, pack, level),
    [pack, level],
  );
  const autoMode = useCallback(
    (cue: Cue) => autoNativeMode(level, pack ? lineHasHardWords(cue.text, pack, level) : undefined),
    [pack, level],
  );
  return { frequency: loaded?.frequency ?? null, pack, isHard, autoMode };
}

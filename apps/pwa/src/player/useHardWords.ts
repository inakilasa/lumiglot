import type { Cue } from "@lumiglot/core";
import {
  type AutoNativeMode,
  autoNativeMode,
  type CefrLevel,
  englishPack,
  type FrequencyList,
  isAboveLevelByLemma,
  type LanguagePack,
  lineHasHardWords,
  offsetsToMark,
} from "@lumiglot/nlp";
import { useCallback, useMemo } from "react";
import { useFrequencyList } from "./useFrequencyList";

export interface HardWords {
  frequency: FrequencyList | null;
  pack: LanguagePack | null;
  isHard: (word: string) => boolean;
  /** Where the words to mark start in a line: the hard ones and the expressions to learn. */
  marksIn: (line: string) => ReadonlySet<number>;
  level: CefrLevel;
  autoMode: (cue: Cue) => AutoNativeMode;
}

const NO_MARKS: ReadonlySet<number> = new Set();

/** What "hard for this learner" means in a language: the same rule in the player and on a screen. */
export function useHardWords(lang: string, level: CefrLevel): HardWords {
  const frequency = useFrequencyList(lang);
  const pack = useMemo(() => (frequency === null ? null : englishPack(frequency)), [frequency]);
  const isHard = useCallback(
    (word: string) => pack !== null && isAboveLevelByLemma(word, pack, level),
    [pack, level],
  );
  const autoMode = useCallback(
    (cue: Cue) => autoNativeMode(level, pack ? lineHasHardWords(cue.text, pack, level) : undefined),
    [pack, level],
  );
  const marksIn = useCallback(
    (line: string) => (pack === null ? NO_MARKS : offsetsToMark(line, pack, isHard, level)),
    [pack, isHard, level],
  );
  return { frequency, pack, isHard, marksIn, level, autoMode };
}

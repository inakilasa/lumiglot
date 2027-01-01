import type { Profile, StoredTrack } from "@lumiglot/core";
import { DICTIONARY_GLOSS_LANG } from "@lumiglot/nlp";
import type { TvTrackKind } from "@lumiglot/subtitles";
import { useState } from "react";
import { levelFor } from "../data/level";
import { useDictionary } from "../dictionary/useDictionary";
import { displayWithDefaults } from "../player/DisplayPrefs";
import { useHardWords } from "../player/useHardWords";
import { makeTvFile, type TvFile, type WordTools } from "./make-file";
import { type ExportBlock, exportBlock } from "./policy";
import { type SaveOutcome, saveTextFile } from "./save-file";

/** The kind the learner already uses in the player: hard words if that is their mode, else both languages when they have them. */
export function defaultKind(mode: string | undefined, hasNative: boolean): TvTrackKind {
  if (mode === "hardWords") return "originalPlusWords";
  return hasNative ? "dual" : "originalPlusWords";
}

export interface TvExport {
  kind: TvTrackKind;
  shift: string;
  file: TvFile | null;
  outcome: SaveOutcome | "error" | null;
  block: ExportBlock;
  setKind: (kind: TvTrackKind) => void;
  setShift: (shift: string) => void;
  prepare: () => void;
  save: () => Promise<void>;
}

/** State of the TV file panel; the heavy work (word lists, dictionary, building) starts only once the panel is open and a button is pressed. */
export function useTvExport(track: StoredTrack, profile: Profile): TvExport {
  const mode = displayWithDefaults(profile.display).subtitleMode;
  const [kind, pickKind] = useState<TvTrackKind>(defaultKind(mode, track.native !== undefined));
  const [shift, pickShift] = useState("0");
  const [file, setFile] = useState<TvFile | null>(null);
  const [outcome, setOutcome] = useState<TvExport["outcome"]>(null);
  const { pack, isHard, frequency, level } = useHardWords(
    track.lang,
    levelFor(profile, track.lang),
  );
  const dictionary = useDictionary(track.lang);
  const words: WordTools | null =
    pack && frequency && dictionary.status === "ready"
      ? { pack, dictionary: dictionary.dictionary, isHard, level }
      : null;
  const glossLangOk = profile.nativeLang.split("-")[0]?.toLowerCase() === DICTIONARY_GLOSS_LANG;
  const block = exportBlock(track, kind, { glossLangOk, wordsReady: words !== null });
  const reset = () => {
    setFile(null);
    setOutcome(null);
  };
  return {
    kind,
    shift,
    file,
    outcome,
    block,
    setKind: (next) => {
      pickKind(next);
      reset();
    },
    setShift: (next) => {
      pickShift(next);
      reset();
    },
    prepare: () => {
      setOutcome(null);
      const seconds = Number(shift.replace(",", "."));
      setFile(makeTvFile(track, kind, kind === "dual" ? null : words, seconds));
    },
    save: async () => {
      if (!file) return;
      try {
        setOutcome(await saveTextFile(file.name, file.text));
      } catch {
        setOutcome("error");
      }
    },
  };
}

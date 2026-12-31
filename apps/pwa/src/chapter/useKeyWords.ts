import type { StoredTrack } from "@lumiglot/core";
import type { CefrLevel, KeyWord } from "@lumiglot/nlp";
import { useEffect, useState } from "react";
import { studyDb } from "../data/db";
import { useDictionary } from "../dictionary/useDictionary";
import { useHardWords } from "../player/useHardWords";
import { loadKeyWords } from "./store";

export type KeyWordsState =
  { status: "loading" | "failed" | "unavailable" } | { status: "ready"; words: readonly KeyWord[] };

/**
 * The words to prepare, worked out once (remount for another film): neither an answer nor a native
 * line that lands late changes the ones to come.
 */
export function useKeyWords(opened: StoredTrack, level: CefrLevel): KeyWordsState {
  const [track] = useState(opened);
  const { pack } = useHardWords(track.lang, level);
  const dictionary = useDictionary(track.lang);
  const [state, setState] = useState<KeyWordsState>({ status: "loading" });
  useEffect(() => {
    if (pack === null || dictionary.status !== "ready") return;
    let live = true;
    loadKeyWords(studyDb(), track, pack, dictionary.dictionary, level).then(
      (words) => live && setState({ status: "ready", words }),
      () => live && setState({ status: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [track, pack, dictionary, level]);
  if (dictionary.status === "unavailable" || dictionary.status === "failed") return dictionary;
  return state;
}

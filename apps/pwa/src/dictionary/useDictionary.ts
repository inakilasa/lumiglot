import { type Dictionary, studyLangOf } from "@lumiglot/nlp";
import { useEffect, useState } from "react";
import { loadDictionary } from "./loadDictionary";

export type DictionaryState =
  | { status: "loading" }
  | { status: "ready"; dictionary: Dictionary }
  | { status: "unavailable" } // no dictionary for this subtitle language
  | { status: "failed" };

/** Loads the dictionary for the subtitle language on first use (the asset is fetched lazily). A new `attempt` number tries again after a failure. */
export function useDictionary(tag: string, attempt = 0): DictionaryState {
  const lang = studyLangOf(tag);
  const [state, setState] = useState<DictionaryState>({ status: "loading" });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` only forces a new load
  useEffect(() => {
    setState({ status: "loading" });
    if (lang === undefined) return;
    let live = true;
    loadDictionary(lang)
      .then((dictionary) => live && setState({ status: "ready", dictionary }))
      .catch(() => live && setState({ status: "failed" }));
    return () => {
      live = false;
    };
  }, [lang, attempt]);
  return lang === undefined ? { status: "unavailable" } : state;
}

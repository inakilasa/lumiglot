import type { Dictionary } from "@lumiglot/nlp";
import { useEffect, useState } from "react";
import { loadEnEsDictionary } from "./loadDictionary";

export type DictionaryState =
  | { status: "loading" }
  | { status: "ready"; dictionary: Dictionary }
  | { status: "unavailable" } // no dictionary for this subtitle language
  | { status: "failed" };

/** Loads the dictionary for the subtitle language on first use (the asset is fetched lazily). */
export function useDictionary(lang: string): DictionaryState {
  const supported = lang === "en" || lang.startsWith("en-");
  const [state, setState] = useState<DictionaryState>({ status: "loading" });
  useEffect(() => {
    setState({ status: "loading" });
    if (!supported) return;
    let live = true;
    loadEnEsDictionary()
      .then((dictionary) => live && setState({ status: "ready", dictionary }))
      .catch(() => live && setState({ status: "failed" }));
    return () => {
      live = false;
    };
  }, [supported]);
  return supported ? state : { status: "unavailable" };
}

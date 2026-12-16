import { type FrequencyList, parseFrequencyList } from "@lumiglot/nlp";
import { useEffect, useState } from "react";

let english: Promise<FrequencyList> | undefined;

/** Lazy-loaded so the list (~190 KB, CC BY-SA, see data/en/SOURCE.md) is fetched only when needed. */
function loadEnglish(): Promise<FrequencyList> {
  english ??= import("../../../../data/en/frequency-25k.txt?raw")
    .then((module) => parseFrequencyList(module.default))
    .catch((error: unknown) => {
      english = undefined; // let a later visit retry, e.g. after coming back online
      throw error;
    });
  return english;
}

/** Frequency list for a subtitle language, or null while loading / when none is bundled. */
export function useFrequencyList(lang: string): FrequencyList | null {
  const [list, setList] = useState<FrequencyList | null>(null);
  const supported = lang === "en" || lang.startsWith("en-");
  useEffect(() => {
    setList(null);
    if (!supported) return;
    let live = true;
    loadEnglish()
      .then((loaded) => live && setList(loaded))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [supported]);
  return list;
}

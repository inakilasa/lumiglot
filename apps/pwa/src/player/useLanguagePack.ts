import { studyLangOf } from "@lumiglot/nlp";
import { useEffect, useState } from "react";
import { type LoadedPack, loadLanguagePack } from "./language-pack";

/** Words of a subtitle language, or null while loading / when there are none for it. */
export function useLanguagePack(tag: string): LoadedPack | null {
  const [loaded, setLoaded] = useState<LoadedPack | null>(null);
  const lang = studyLangOf(tag);
  useEffect(() => {
    setLoaded(null);
    if (lang === undefined) return;
    let live = true;
    loadLanguagePack(lang)
      .then((pack) => live && setLoaded(pack))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [lang]);
  return loaded;
}

import {
  type Dictionary,
  MAX_DICTIONARY_CHARS,
  parseDictionary,
  type StudyLang,
} from "@lumiglot/nlp";

/** Into the language `glossLangOf` says (CC BY-SA 4.0, see the SOURCE.md next to each file). */
const FILES: Readonly<Record<StudyLang, () => Promise<{ default: string }>>> = {
  en: () => import("../../../../data/en-es/dictionary.json?url"),
  fr: () => import("../../../../data/fr-es/dictionary.json?url"),
  it: () => import("../../../../data/it-es/dictionary.json?url"),
  es: () => import("../../../../data/es-en/dictionary.json?url"),
};

const loading = new Map<StudyLang, Promise<Dictionary>>();

/**
 * Dictionary of a language. A separate asset fetched on first use, never part of the JS bundle;
 * the service worker precaches it for offline use.
 */
export function loadDictionary(
  lang: StudyLang,
  fetchText: (url: string) => Promise<string> = fetchCapped,
): Promise<Dictionary> {
  const started = loading.get(lang);
  if (started) return started;
  const dictionary = FILES[lang]()
    .then((module) => fetchText(module.default))
    .then(parseDictionary)
    .catch((error: unknown) => {
      loading.delete(lang); // let a later lookup retry, e.g. after coming back online
      throw error;
    });
  loading.set(lang, dictionary);
  return dictionary;
}

/** Exported for tests. */
export async function fetchCapped(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`dictionary download failed: HTTP ${response.status}`);
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_DICTIONARY_CHARS) throw new Error("dictionary file too large");
  const body = await response.text();
  if (body.length > MAX_DICTIONARY_CHARS) throw new Error("dictionary file too large");
  return body;
}

/** For tests. */
export function resetDictionaryCache(): void {
  loading.clear();
}

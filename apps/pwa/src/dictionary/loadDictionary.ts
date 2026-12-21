import { type Dictionary, MAX_DICTIONARY_CHARS, parseDictionary } from "@lumiglot/nlp";

let english: Promise<Dictionary> | undefined;

/**
 * English→Spanish dictionary (CC BY-SA 4.0, see data/en-es/SOURCE.md). A separate asset fetched on
 * first use, never part of the JS bundle; the service worker precaches it for offline use.
 */
export function loadEnEsDictionary(
  fetchText: (url: string) => Promise<string> = fetchCapped,
): Promise<Dictionary> {
  english ??= import("../../../../data/en-es/dictionary.json?url")
    .then((module) => fetchText(module.default))
    .then(parseDictionary)
    .catch((error: unknown) => {
      english = undefined; // let a later lookup retry, e.g. after coming back online
      throw error;
    });
  return english;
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
  english = undefined;
}

// The offline dictionaries and word lists, one set per language, loaded the first time a mode or a
// word needs them and kept while the service worker lives. Their files are the extension's own (not
// listed as web-accessible), so only the extension itself can read them.
import {
  buildPack,
  type Dictionary,
  type LanguagePack,
  MAX_DICTIONARY_CHARS,
  parseDictionary,
  type StudyLang,
} from "@lumiglot/nlp";
import { browser } from "wxt/browser";

// Copied into the build by wxt.config.ts (hook build:publicAssets).
const FILES = {
  en: {
    dictionary: "/data/en-es-dictionary.json",
    frequency: "/data/en-frequency-25k.txt",
    lemmas: null,
  },
  fr: {
    dictionary: "/data/fr-es-dictionary.json",
    frequency: "/data/fr-frequency-25k.txt",
    lemmas: "/data/fr-lemmas.txt",
  },
  it: {
    dictionary: "/data/it-es-dictionary.json",
    frequency: "/data/it-frequency-25k.txt",
    lemmas: "/data/it-lemmas.txt",
  },
  es: {
    dictionary: "/data/es-en-dictionary.json",
    frequency: "/data/es-frequency-25k.txt",
    lemmas: "/data/es-lemmas.txt",
  },
} as const satisfies Record<
  StudyLang,
  { dictionary: string; frequency: string; lemmas: string | null }
>;
type Files = (typeof FILES)[StudyLang];
type OwnFile = Files["dictionary"] | Files["frequency"] | NonNullable<Files["lemmas"]>;

export interface LanguageData {
  pack: LanguagePack;
  dictionary: Dictionary;
}

const MAX_LIST_CHARS = 2_000_000;

async function fetchOwnText(path: OwnFile, maxChars: number): Promise<string> {
  const response = await fetch(new URL(path, browser.runtime.getURL("/")));
  if (!response.ok) throw new Error(`own file failed: HTTP ${response.status}`);
  const body = await response.text();
  if (body.length > maxChars) throw new Error("own file too large");
  return body;
}

async function readLanguage(lang: StudyLang): Promise<LanguageData> {
  const files = FILES[lang];
  const [dictionary, frequency, lemmas] = await Promise.all([
    fetchOwnText(files.dictionary, MAX_DICTIONARY_CHARS),
    fetchOwnText(files.frequency, MAX_LIST_CHARS),
    files.lemmas ? fetchOwnText(files.lemmas, MAX_LIST_CHARS) : "",
  ]);
  return {
    dictionary: parseDictionary(dictionary),
    pack: buildPack(lang, { frequency, lemmas }).pack,
  };
}

const loading = new Map<StudyLang, Promise<LanguageData>>();

export function loadLanguage(lang: StudyLang): Promise<LanguageData> {
  const started = loading.get(lang);
  if (started) return started;
  const data = readLanguage(lang).catch((error: unknown) => {
    loading.delete(lang); // a later lookup tries again
    throw error;
  });
  loading.set(lang, data);
  return data;
}

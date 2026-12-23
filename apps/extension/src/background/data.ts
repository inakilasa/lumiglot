// The offline dictionary and the word-frequency list, loaded the first time a mode or a word needs
// them and kept while the service worker lives. Their files are the extension's own (not listed as
// web-accessible), so only the extension itself can read them.
import {
  type Dictionary,
  englishPack,
  type LanguagePack,
  MAX_DICTIONARY_CHARS,
  parseDictionary,
  parseFrequencyList,
} from "@lumiglot/nlp";
import { browser } from "wxt/browser";

// Copied into the build by wxt.config.ts (hook build:publicAssets).
const DICTIONARY_FILE = "/data/en-es-dictionary.json";
const FREQUENCY_FILE = "/data/en-frequency-25k.txt";

export interface EnglishData {
  pack: LanguagePack;
  dictionary: Dictionary;
}

const MAX_FREQUENCY_CHARS = 2_000_000;

async function fetchOwnText(
  path: "/data/en-es-dictionary.json" | "/data/en-frequency-25k.txt",
  maxChars: number,
): Promise<string> {
  const response = await fetch(new URL(path, browser.runtime.getURL("/")));
  if (!response.ok) throw new Error(`own file failed: HTTP ${response.status}`);
  const body = await response.text();
  if (body.length > maxChars) throw new Error("own file too large");
  return body;
}

let english: Promise<EnglishData> | undefined;

export function loadEnglish(): Promise<EnglishData> {
  english ??= Promise.all([
    fetchOwnText(DICTIONARY_FILE, MAX_DICTIONARY_CHARS),
    fetchOwnText(FREQUENCY_FILE, MAX_FREQUENCY_CHARS),
  ])
    .then(([dictionaryText, frequencyText]) => ({
      dictionary: parseDictionary(dictionaryText),
      pack: englishPack(parseFrequencyList(frequencyText)),
    }))
    .catch((error: unknown) => {
      english = undefined; // a later lookup tries again
      throw error;
    });
  return english;
}

export const isEnglish = (lang: string) => lang === "en" || lang.startsWith("en-");

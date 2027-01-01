// The languages Lumiglot can teach words of: one place that turns a subtitle language into its pack.
// The word lists are files each app loads its own way; here they are plain text.
import { englishPack } from "./en/pack";
import { spanishPack } from "./es/pack";
import { parseFormTable } from "./form-table";
import { parseLemmaTable } from "./fr/lemma";
import { frenchPack } from "./fr/pack";
import { type FrequencyList, parseFrequencyList } from "./frequency";
import { parseLemmaTableIt } from "./it/lemma";
import { italianPack } from "./it/pack";
import type { LanguagePack } from "./pack";

export const STUDY_LANGS = ["en", "fr", "it", "es"] as const;
export type StudyLang = (typeof STUDY_LANGS)[number];

/** Texts of the files in `data/<language>`. */
export interface WordLists {
  frequency: string;
  /** Table of forms (`lemmas.txt`), for the languages that need one; empty otherwise. */
  lemmas: string;
}

export const isStudyLang = (lang: string): lang is StudyLang =>
  (STUDY_LANGS as readonly string[]).includes(lang);

/** "fr-CA" → "fr"; undefined when there are no words for that language. */
export function studyLangOf(tag: string): StudyLang | undefined {
  const base = tag.toLowerCase().split("-")[0] ?? "";
  return isStudyLang(base) ? base : undefined;
}

const BUILDERS: Readonly<Record<StudyLang, (list: FrequencyList, lemmas: string) => LanguagePack>> =
  {
    en: (list) => englishPack(list),
    fr: (list, lemmas) => frenchPack(list, parseLemmaTable(lemmas)),
    it: (list, lemmas) => italianPack(list, parseLemmaTableIt(lemmas)),
    es: (list, lemmas) => spanishPack(list, parseFormTable(lemmas)),
  };

/** The pack of a language and its words in order of frequency. */
export function buildPack(
  lang: StudyLang,
  lists: WordLists,
): { pack: LanguagePack; frequency: FrequencyList } {
  const frequency = parseFrequencyList(lists.frequency);
  return { pack: BUILDERS[lang](frequency, lists.lemmas), frequency };
}

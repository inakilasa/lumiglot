// Entry of the bundle that runs inside the Jellyfin plugin. The C# side calls these functions with
// strings and gets JSON text back.
import { CEFR_LEVELS } from "@lumiglot/core";
import {
  buildPack,
  DICTIONARY_GLOSS_LANG,
  isStudyLang,
  parseDictionary,
  type StudyLang,
} from "@lumiglot/nlp";
import { z } from "zod";
import { inspect, sample } from "./inspect";
import { lookupWord, prepare, type WordTools } from "./prepare";
import { installSegmenter } from "./segmenter";

installSegmenter();

const inputSchema = z.object({
  study: z.string(),
  native: z.string().nullable(),
  studyLang: z.string(),
  nativeLang: z.string(),
  level: z.enum(CEFR_LEVELS),
});

const loaded = new Map<StudyLang, WordTools>();

/** Word hints explain in Spanish, the only language of the dictionaries shipped so far. */
const toolsFor = (studyLang: string, nativeLang: string) =>
  isStudyLang(studyLang) && nativeLang === DICTIONARY_GLOSS_LANG
    ? (loaded.get(studyLang) ?? null)
    : null;

const api = {
  /** The word data of one language; `lemmas` is empty when it needs no table of forms. */
  load(lang: string, frequency: string, lemmas: string, dictionary: string): void {
    if (!isStudyLang(lang)) return;
    loaded.set(lang, {
      pack: buildPack(lang, { frequency, lemmas }).pack,
      dictionary: parseDictionary(dictionary),
    });
  },
  prepare(json: string): string {
    const input = inputSchema.parse(JSON.parse(json));
    return JSON.stringify(prepare(input, toolsFor(input.studyLang, input.nativeLang)));
  },
  /** A few lines of a track, to recognise it. */
  sample: (text: string): string => JSON.stringify(sample(text)),
  /** Whether a text is a subtitle file, and how far it is from a track of the film ("" when none). */
  inspect: (text: string, reference: string): string => JSON.stringify(inspect(text, reference)),
  lookup(line: string, index: number, studyLang: string, nativeLang: string): string {
    const tools = toolsFor(studyLang, nativeLang);
    return JSON.stringify(tools ? lookupWord(line, index, tools) : []);
  },
};

export type EngineApi = typeof api;

Object.defineProperty(globalThis, "lumiglotEngine", { value: api });

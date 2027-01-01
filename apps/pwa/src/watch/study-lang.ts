// Which language the subtitle search starts in (M7d-T1), and the last one the learner used.
import { STUDY_LANGS } from "@lumiglot/nlp";
import { z } from "zod";

const STORAGE_KEY = "lumiglot.watch.lastLang";
const DEFAULT_LANG = "en";

const langSchema = z.enum(STUDY_LANGS);

type Reader = Pick<Storage, "getItem">;
type Writer = Pick<Storage, "setItem">;

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // blocked storage (private mode, policy): the choice is just not remembered
  }
}

/** The stored last language, or undefined when absent or invalid. */
export function readLastLang(storage: Reader | undefined = safeStorage()): string | undefined {
  try {
    const parsed = langSchema.safeParse(storage?.getItem(STORAGE_KEY));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function rememberLang(lang: string, storage: Writer | undefined = safeStorage()): void {
  const parsed = langSchema.safeParse(lang);
  if (!parsed.success) return;
  try {
    storage?.setItem(STORAGE_KEY, parsed.data);
  } catch {
    // Quota or blocked: nothing to do.
  }
}

/**
 * Languages to choose for a film: the ones to study, and the film's own when it is another one
 * (kept from before, or named by its file), so that the choice never shows a wrong language.
 */
export const filmLangs = (current: string): readonly string[] =>
  langSchema.safeParse(current).success ? STUDY_LANGS : [...STUDY_LANGS, current];

/**
 * Start language: the learner's study language when they set one, else the last language used,
 * else English. The profile's default study language is "en", which cannot be told apart from
 * "never chosen", so "en" there defers to the last language used.
 */
export function defaultStudyLang(profileLang: string | undefined, lastLang: string | undefined) {
  const profile = langSchema.safeParse(profileLang?.split("-")[0]);
  if (profile.success && profile.data !== DEFAULT_LANG) return profile.data;
  return langSchema.safeParse(lastLang).data ?? DEFAULT_LANG;
}

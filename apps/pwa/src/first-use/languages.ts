// What each language really gets today (redesign brief: offer only what works, and say its limits).
// Facts from the code: some languages have words of their own (hard words, level test), and their
// offline dictionaries translate into Spanish only.
import { studyLangOf } from "@lumiglot/nlp";
import type { MessageKey } from "../i18n/i18n";
import { SUBTITLE_LANGS } from "../watch/study-lang";

export interface LanguageOffer {
  code: string;
  /** null: everything works for it. */
  limit: MessageKey | null;
}

/** Languages to learn: those with words fully; the others only with subtitles and sync. */
export const TARGET_OFFERS: readonly LanguageOffer[] = SUBTITLE_LANGS.map((code) => ({
  code,
  limit: studyLangOf(code) ? null : "firstUse.target.limited",
}));

/** My language: Spanish gets the dictionary; the others only the line in their language. */
export const NATIVE_OFFERS: readonly LanguageOffer[] = SUBTITLE_LANGS.map((code) => ({
  code,
  limit: code === "es" ? null : "firstUse.native.limited",
}));

/** Native choices for a target: never the same language. */
export function nativeOffersFor(target: string): readonly LanguageOffer[] {
  return NATIVE_OFFERS.filter((offer) => offer.code !== target);
}

/** My language once the one I learn changes: kept, or (now the same one) swapped with the old one. */
export function nativeAfterTarget(native: string, target: string, previousTarget: string): string {
  if (native !== target) return native;
  const offers = nativeOffersFor(target);
  return (offers.find((offer) => offer.code === previousTarget) ?? offers[0])?.code ?? native;
}

/** The level test needs a word list of the language. */
export const hasLevelTest = (target: string) => studyLangOf(target) !== undefined;

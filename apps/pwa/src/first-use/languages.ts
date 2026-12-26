// What each language really gets today (redesign brief: offer only what works, and say its limits).
// Facts from the code: only English has a word-frequency pack (hard words, level test), and the
// offline dictionary translates English into Spanish only.
import type { MessageKey } from "../i18n/i18n";
import { SUBTITLE_LANGS } from "../watch/study-lang";

export interface LanguageOffer {
  code: string;
  /** null: everything works for it. */
  limit: MessageKey | null;
}

/** Languages to learn: English fully; the others only with subtitles and sync. */
export const TARGET_OFFERS: readonly LanguageOffer[] = SUBTITLE_LANGS.map((code) => ({
  code,
  limit: code === "en" ? null : "firstUse.target.limited",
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

/** The level test only exists for English (it uses the English word list). */
export const hasLevelTest = (target: string) => target === "en";

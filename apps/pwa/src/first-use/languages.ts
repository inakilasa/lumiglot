// What each language really gets today (redesign brief: offer only what works, and say its limits).
// Only languages with words of their own (hard words, level test) can be learnt; the offline
// dictionaries explain Spanish in English, and the rest in Spanish.
import { readsGlosses, STUDY_LANGS } from "@lumiglot/nlp";
import type { MessageKey } from "../i18n/i18n";

export interface LanguageOffer {
  code: string;
  /** null: everything works for it. */
  limit: MessageKey | null;
}

/** Languages to learn: everything works for all of them. */
export const TARGET_OFFERS: readonly LanguageOffer[] = STUDY_LANGS.map((code) => ({
  code,
  limit: null,
}));

const NATIVE_LANGS = ["en", "es", "fr", "de", "it", "pt"] as const;

/**
 * My language, for what is being learnt: never the same one. The one the dictionary explains in
 * gets everything; the others, only the line in their language.
 */
export function nativeOffersFor(target: string): readonly LanguageOffer[] {
  return NATIVE_LANGS.filter((code) => code !== target).map((code) => ({
    code,
    limit: readsGlosses(code, target) ? null : "firstUse.native.limited",
  }));
}

/** My language once the one I learn changes: kept, or (now the same one) swapped with the old one. */
export function nativeAfterTarget(native: string, target: string, previousTarget: string): string {
  if (native !== target) return native;
  const offers = nativeOffersFor(target);
  return (offers.find((offer) => offer.code === previousTarget) ?? offers[0])?.code ?? native;
}

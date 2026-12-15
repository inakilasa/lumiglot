import en from "./en.json";
import es from "./es.json";

export type MessageKey = keyof typeof en;
export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

// `satisfies` makes the build fail if a catalog misses a key that English has.
const catalogs = { en, es } satisfies Record<Locale, Record<MessageKey, string>>;

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/** First supported locale from the browser preference list (e.g. "es-ES" → "es"), else English. */
export function pickLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0] ?? "";
    if (isLocale(base)) return base;
  }
  return "en";
}

export type Translate = (key: MessageKey) => string;

export function createTranslator(locale: Locale): Translate {
  return (key) => catalogs[locale][key];
}

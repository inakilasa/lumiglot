import { isLocale, type Locale, pickLocale } from "./i18n";

// The interface language someone picks by hand must survive a reload (redesign: it is the first
// thing the first use offers). It is a display preference, not study data: kept in this
// browser's local storage, never in backups, and the system language still decides until a pick.
const KEY = "lumiglot.locale";

/** The language picked by hand, else the first supported one of the system. */
export function initialLocale(stored: string | null, preferred: readonly string[]): Locale {
  return stored !== null && isLocale(stored) ? stored : pickLocale(preferred);
}

export function readStoredLocale(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function storeLocale(locale: Locale): void {
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // Storage refused (private mode, quota): the pick lasts for this visit only.
  }
}

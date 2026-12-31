const LANGUAGES: Readonly<Record<string, string>> = { en: "en-US", es: "es-ES" };

/** The interface language as the catalog names it; English when it is not one of ours. */
export const catalogLanguage = (locale = "en"): string =>
  LANGUAGES[locale.split("-")[0] ?? ""] ?? "en-US";

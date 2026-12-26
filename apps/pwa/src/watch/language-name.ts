/** A language's name in the interface language ("en" → "inglés"); the code when unknown. */
export function languageName(locale: string, code: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The same name as a label standing alone (a row, an option): first letter in capitals. */
export function languageLabel(locale: string, code: string): string {
  const name = languageName(locale, code);
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

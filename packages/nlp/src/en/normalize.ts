// Normal form of an English word: the key for lemmas and lookups.

/** Lowercase, curly apostrophes made straight. */
export function normalizeEn(word: string): string {
  return word.toLowerCase().replaceAll("’", "'");
}

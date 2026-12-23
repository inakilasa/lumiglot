// A small guess of a caption track's language from its own words: YouTube's page shows no language
// code to an extension (without running code inside the page). Few, distinctive words per language.
const WORDS: Record<string, readonly string[]> = {
  en: ["the", "and", "you", "that", "was", "with", "this", "have", "are", "what", "your", "they"],
  es: ["el", "los", "las", "una", "pero", "como", "está", "muy", "por", "para", "con", "del", "yo"],
  fr: [
    "le",
    "les",
    "des",
    "une",
    "est",
    "pas",
    "vous",
    "je",
    "nous",
    "dans",
    "avec",
    "pour",
    "qui",
  ],
  de: [
    "der",
    "die",
    "das",
    "und",
    "ist",
    "nicht",
    "ich",
    "ein",
    "eine",
    "mit",
    "auf",
    "für",
    "sie",
  ],
  it: ["il", "gli", "che", "non", "sono", "per", "con", "ho", "questo", "anche", "ma", "della"],
  pt: ["os", "não", "uma", "com", "para", "você", "isso", "são", "mas", "eu", "em", "um", "ele"],
};
const MIN_HITS = 4;

/** The language tag best matching the words of `texts`; "en" when nothing is clear. */
export function guessLanguage(texts: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const text of texts) {
    for (const word of text.toLowerCase().split(/[^\p{L}']+/u)) {
      for (const [lang, words] of Object.entries(WORDS)) {
        if (words.includes(word)) counts.set(lang, (counts.get(lang) ?? 0) + 1);
      }
    }
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  if (!best || best[1] < MIN_HITS) return "en";
  if (second && second[1] * 1.3 > best[1]) return "en";
  return best[0];
}

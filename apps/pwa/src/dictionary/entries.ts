import type { Dictionary, DictionarySense, LanguagePack } from "@lumiglot/nlp";
import { lookupDictionary } from "@lumiglot/nlp";

/** One dictionary result for the word panel: the term shown and its senses. */
export interface DictionaryResult {
  term: string;
  kind: "word" | "expression";
  senses: readonly DictionarySense[];
}

/**
 * Entries for the selected words (offsets in `line`, either order): each word's lemma, then the
 * known multi-word expressions of the line that include a selected word. Words without an
 * entry are left out, so an empty list means "not found".
 */
export function lookupSelection(
  dictionary: Dictionary,
  pack: LanguagePack,
  line: string,
  from: number,
  to: number,
): DictionaryResult[] {
  const start = Math.min(from, to);
  const last = Math.max(from, to);
  const tokens = pack.tokenize(line);
  const selected = tokens.flatMap((token, index) =>
    token.index >= start && token.index <= last ? [index] : [],
  );
  const results: DictionaryResult[] = [];
  const seen = new Set<string>();
  const add = (term: string, kind: DictionaryResult["kind"], key: string) => {
    const senses = lookupDictionary(dictionary, key);
    if (senses === undefined || seen.has(key)) return;
    seen.add(key);
    results.push({ term, kind, senses });
  };
  for (const index of selected) {
    const token = tokens[index];
    if (token === undefined) continue;
    const lemma = pack.lemma(token);
    add(lemma, "word", lemma);
  }
  for (const mwe of pack.findMwes(tokens)) {
    if (selected.some((index) => index >= mwe.start && index < mwe.end)) {
      add(mwe.canonical, "expression", mwe.canonical);
    }
  }
  return results;
}

import { expressionText } from "../expressions";
import type { LanguagePack } from "../pack";
import { type Dictionary, type DictionarySense, lookupDictionary } from "./format";

/** One dictionary result for the word panel: the term shown and its senses. */
export interface DictionaryResult {
  term: string;
  kind: "word" | "expression";
  /** An expression as written in the line ("turn it off"). */
  text?: string;
  senses: readonly DictionarySense[];
}

/**
 * Entries for the selected words (offsets in `line`, either order): the known multi-word
 * expressions of the line that a selected word belongs to, then each word's lemma. Expressions go
 * first: in one, a word alone means something else. Words without an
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
  const add = (found: Omit<DictionaryResult, "senses">) => {
    const senses = lookupDictionary(dictionary, found.term);
    if (senses === undefined || seen.has(found.term)) return;
    seen.add(found.term);
    results.push({ ...found, senses });
  };
  for (const mwe of pack.findMwes(tokens)) {
    if (!mwe.parts.some((part) => selected.includes(part))) continue;
    const text = expressionText(line, tokens, mwe);
    add({ term: mwe.canonical, kind: "expression", text });
  }
  for (const index of selected) {
    const token = tokens[index];
    if (token === undefined) continue;
    for (const term of pack.readings?.(tokens, index) ?? [pack.lemma(token)])
      add({ term, kind: "word" });
  }
  return results;
}

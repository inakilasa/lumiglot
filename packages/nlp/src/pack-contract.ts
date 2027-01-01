// A quick check a new language pack runs on its own sample lines: it lists what is wrong, in plain words.
// Used in each pack's test: `expect(checkPack(pack, lines)).toEqual([])`.

import { type LanguagePack, PRIORITY_CATEGORIES } from "./pack";
import { glossLangOf } from "./subtitle-modes";

/** Problems found in `pack` over `lines` (empty = none). Not a replacement for tests of the pack's own rules. */
export function checkPack(pack: LanguagePack, lines: readonly string[]): string[] {
  const problems: string[] = [];
  if (!/^[a-z]{2}$/.test(pack.iso))
    problems.push(`iso "${pack.iso}" must be two lower-case letters`);
  for (const category of pack.categories) {
    if (!PRIORITY_CATEGORIES.includes(category)) problems.push(`unknown category "${category}"`);
  }
  for (const line of lines) {
    const tokens = pack.tokenize(line);
    for (const token of tokens) {
      if (line.slice(token.index, token.index + token.text.length) !== token.text) {
        problems.push(
          `"${token.text}": index ${token.index} does not point at the word in "${line}"`,
        );
      }
      const lemma = pack.lemma(token);
      if (lemma === "") problems.push(`"${token.text}": empty lemma`);
      const rank = pack.frequencyRank(lemma);
      if (rank !== undefined && !(Number.isInteger(rank) && rank >= 1)) {
        problems.push(`"${lemma}": rank ${rank} must be a whole number from 1`);
      }
    }
    for (const mwe of pack.findMwes(tokens)) {
      if (!(mwe.start >= 0 && mwe.start < mwe.end && mwe.end <= tokens.length)) {
        problems.push(
          `expression "${mwe.canonical}" lies outside the ${tokens.length} tokens of "${line}"`,
        );
      }
    }
    for (const span of pack.findPriorities(tokens, glossLangOf(pack.iso))) {
      if (!(span.start >= 0 && span.start < span.end && span.end <= tokens.length)) {
        problems.push(`priority span ${span.start}-${span.end} lies outside "${line}"`);
      }
    }
  }
  return problems;
}

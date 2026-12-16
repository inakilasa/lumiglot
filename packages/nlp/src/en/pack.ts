// English language pack: tokenizer + rule-based lemmatizer + frequency list by lemma.
import type { FrequencyList } from "../frequency";
import type { LanguagePack } from "../pack";
import { PRIORITY_CATEGORIES } from "../pack";
import type { Token } from "../token";
import { type IsKnownWord, lemmatizeEn } from "./lemma";
import { buildMweIndex, findMwesEn, type MweIndex } from "./mwe";
import { findPrioritiesEn } from "./priority";
import { tokenizeEn } from "./tokenize";

/**
 * Lemma → best rank among its forms. The list is walked most frequent first, so the first form
 * seen for a lemma sets its rank ("is" ranks "be"). The list's contraction fragments ("don",
 * "didn") become lemmas of their own; harmless, no real lemma collides with them.
 */
function rankByLemma(list: FrequencyList, isKnown: IsKnownWord): Map<string, number> {
  const ranks = new Map<string, number>();
  const byRank = [...list].sort((a, b) => a[1] - b[1]);
  for (const [word, rank] of byRank) {
    const lemma = lemmatizeEn(word, isKnown);
    if (!ranks.has(lemma)) ranks.set(lemma, rank);
  }
  return ranks;
}

/** English pack over a frequency list (also its dictionary). Lemma ranks and the expression index are built on first use. */
export function englishPack(list: FrequencyList): LanguagePack {
  const isKnown: IsKnownWord = (word) => list.has(word);
  const lemmaOf = (word: string) => lemmatizeEn(word, isKnown);
  let lemmaRanks: Map<string, number> | undefined;
  let mweIndex: MweIndex | undefined;
  const findMwes = (tokens: readonly Token[]) => {
    mweIndex ??= buildMweIndex(lemmaOf);
    return findMwesEn(
      mweIndex,
      tokens,
      tokens.map((t) => lemmaOf(t.normal)),
    );
  };
  return {
    iso: "en",
    tokenize: tokenizeEn,
    lemma: (token: Token) => lemmaOf(token.normal),
    findMwes,
    findPriorities(tokens: readonly Token[], nativeLang: string) {
      return findPrioritiesEn(tokens, findMwes(tokens), nativeLang);
    },
    frequencyRank(lemma: string) {
      lemmaRanks ??= rankByLemma(list, isKnown);
      return lemmaRanks.get(lemma);
    },
    categories: PRIORITY_CATEGORIES,
  };
}

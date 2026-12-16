// English language pack: tokenizer + rule-based lemmatizer + frequency list by lemma.
import type { FrequencyList } from "../frequency";
import type { LanguagePack } from "../pack";
import { PRIORITY_CATEGORIES } from "../pack";
import type { Token } from "../token";
import { lemmatizeEn } from "./lemma";
import { tokenizeEn } from "./tokenize";

/**
 * Lemma → best rank among its forms. The list is walked most frequent first, so the first form
 * seen for a lemma sets its rank ("went" can rank "go" if it came first).
 */
function rankByLemma(list: FrequencyList): Map<string, number> {
  const isKnown = (word: string) => list.has(word);
  const ranks = new Map<string, number>();
  const byRank = [...list].sort((a, b) => a[1] - b[1]);
  for (const [word, rank] of byRank) {
    const lemma = lemmatizeEn(word, isKnown);
    if (!ranks.has(lemma)) ranks.set(lemma, rank);
  }
  return ranks;
}

/** English pack over a frequency list (also its dictionary). Lemma ranks are built on first use. */
export function englishPack(list: FrequencyList): LanguagePack {
  const isKnown = (word: string) => list.has(word);
  let lemmaRanks: Map<string, number> | undefined;
  return {
    iso: "en",
    tokenize: tokenizeEn,
    lemma: (token: Token) => lemmatizeEn(token.normal, isKnown),
    findMwes: () => [], // M4-T2
    frequencyRank(lemma: string) {
      lemmaRanks ??= rankByLemma(list);
      return lemmaRanks.get(lemma);
    },
    categories: PRIORITY_CATEGORIES,
  };
}

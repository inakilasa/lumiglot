// French language pack: tokenizer + table of forms + frequency list by lemma + expressions.
import type { FrequencyList } from "../frequency";
import type { LanguagePack } from "../pack";
import type { Token } from "../token";
import { type LemmaTable, lemmatizeFr } from "./lemma";
import { buildMweIndexFr, findMwesFr, type MweIndexFr } from "./mwe";
import { findPrioritiesFr } from "./priority";
import { tokenizeFr } from "./tokenize";

/** Lemma → best rank among its forms ("est" ranks "être"). */
function rankByLemma(list: FrequencyList, table: LemmaTable): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const [word, rank] of [...list].sort((a, b) => a[1] - b[1])) {
    const lemma = lemmatizeFr(word, table);
    if (!ranks.has(lemma)) ranks.set(lemma, rank);
  }
  return ranks;
}

const BEFORE_NOUN = new Set(
  `le la l' les un une des du au aux ce cet cette ces mon ton son ma ta sa mes tes ses
   notre votre leur nos vos leurs en chaque`.split(/\s+/),
);
const CAPITALISED = /^\p{Lu}/u;

/** "l'été" is the summer before it is "been"; "Paris" inside a line is a name, not bets. */
function readingsFr(
  tokens: readonly Token[],
  index: number,
  lemma: (token: Token) => string,
): string[] {
  const token = tokens[index];
  if (token === undefined) return [];
  if (index > 0 && token.afterPunctuation !== true && CAPITALISED.test(token.text))
    return [token.normal];
  const isNoun = BEFORE_NOUN.has(tokens[index - 1]?.normal ?? "");
  return isNoun ? [token.normal, lemma(token)] : [lemma(token)];
}

/** French pack over a frequency list and a table of forms (`parseLemmaTable`). */
export function frenchPack(list: FrequencyList, table: LemmaTable): LanguagePack {
  let lemmaRanks: Map<string, number> | undefined;
  let mweIndex: MweIndexFr | undefined;
  const lemmasOf = (tokens: readonly Token[]) => tokens.map((t) => lemmatizeFr(t.normal, table));
  const findMwes = (tokens: readonly Token[]) => {
    mweIndex ??= buildMweIndexFr((word) => lemmatizeFr(word, table));
    return findMwesFr(mweIndex, tokens, lemmasOf(tokens));
  };
  const lemma = (token: Token) => lemmatizeFr(token.normal, table);
  return {
    iso: "fr",
    tokenize: tokenizeFr,
    lemma,
    readings: (tokens, index) => readingsFr(tokens, index, lemma),
    findMwes,
    findPriorities: (tokens, nativeLang) =>
      findPrioritiesFr({ tokens, lemmas: lemmasOf(tokens) }, findMwes(tokens), nativeLang),
    frequencyRank(lemma) {
      lemmaRanks ??= rankByLemma(list, table);
      return lemmaRanks.get(lemma);
    },
    categories: ["irregular-verb", "idiom", "slang", "false-friend", "tense-pattern"],
  };
}

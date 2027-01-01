// Spanish language pack: tokenizer + table of forms + frequency list by lemma + expressions.
import type { FormTable } from "../form-table";
import type { FrequencyList } from "../frequency";
import type { LanguagePack } from "../pack";
import type { Token } from "../token";
import { isInfinitive, lemmatizeEs } from "./lemma";
import { buildMweIndexEs, findMwesEs, type MweIndexEs } from "./mwe";
import { findPrioritiesEs } from "./priority";
import { FALSE_FRIENDS_ES_EN } from "./priority-list";
import { tokenizeEs } from "./tokenize";

const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
const BEFORE_NOUN = words(
  `el la los las un una unos unas del al este esta estos estas ese esa esos esas aquel aquella
   aquellos aquellas mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra algún
   alguna ningún ninguna otro otra mucho mucha muchos muchas cada qué sin con de`,
);
const BEFORE_VERB = words("yo tú él ella nosotros ellos ellas usted no me te se nos os lo le les");
const CAPITALISED = /^\p{Lu}/u;
/** A word that looks English but is not is taught as a word of this level, however common it is. */
const FALSE_FRIEND_LEVEL = "B1";

/** "la cocina" is a kitchen before it is "cooks"; "me cocina" is the verb. */
function readingsEs(
  tokens: readonly Token[],
  index: number,
  lemma: (token: Token) => string,
  table: FormTable,
): string[] {
  const token = tokens[index];
  if (token === undefined) return [];
  if (index > 0 && token.afterPunctuation !== true && CAPITALISED.test(token.text))
    return [token.normal];
  const readings = [lemma(token), table.second.get(token.normal)].filter((l) => l !== undefined);
  const before = token.afterPunctuation ? "" : (tokens[index - 1]?.normal ?? "");
  const isVerb = (word: string) => Number(isInfinitive(word));
  if (BEFORE_NOUN.has(before)) return readings.sort((a, b) => isVerb(a) - isVerb(b));
  return BEFORE_VERB.has(before) ? readings.sort((a, b) => isVerb(b) - isVerb(a)) : readings;
}

/** Spanish pack over a frequency list and a table of forms (`parseFormTable`). */
export function spanishPack(list: FrequencyList, table: FormTable): LanguagePack {
  let lemmaRanks: Map<string, number> | undefined;
  let mweIndex: MweIndexEs | undefined;
  const isListed = (word: string) => list.has(word);
  const lemma = (token: Token) => lemmatizeEs(token.normal, table, isListed);
  const findMwes = (tokens: readonly Token[]) => {
    mweIndex ??= buildMweIndexEs(table);
    return findMwesEs(mweIndex, tokens, tokens.map(lemma), table);
  };
  return {
    iso: "es",
    tokenize: tokenizeEs,
    lemma,
    readings: (tokens, index) => readingsEs(tokens, index, lemma, table),
    findMwes,
    findPriorities: (tokens, nativeLang) =>
      findPrioritiesEs({ tokens, lemmas: tokens.map(lemma), table }, findMwes(tokens), nativeLang),
    frequencyRank(word) {
      lemmaRanks ??= rankByLemma(list, (w) => lemmatizeEs(w, table, isListed));
      return lemmaRanks.get(word);
    },
    ownLevel(word) {
      if (table.transparent.has(word)) return "A1";
      return FALSE_FRIENDS_ES_EN.has(word) ? FALSE_FRIEND_LEVEL : undefined;
    },
    categories: ["irregular-verb", "idiom", "slang", "false-friend", "tense-pattern"],
  };
}

/** Lemma → best rank among its forms ("soy" ranks "ser"). */
function rankByLemma(list: FrequencyList, lemmaOf: (word: string) => string): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const [word, rank] of [...list].sort((a, b) => a[1] - b[1])) {
    const lemma = lemmaOf(word);
    if (!ranks.has(lemma)) ranks.set(lemma, rank);
  }
  return ranks;
}

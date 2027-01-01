// Italian language pack: tokenizer + table of forms + frequency list by lemma + expressions.
import type { FrequencyList } from "../frequency";
import type { LanguagePack } from "../pack";
import type { Token } from "../token";
import { isProclitic } from "./clitics";
import { isInfinitive, type LemmaTableIt, lemmatizeIt } from "./lemma";
import { buildMweIndexIt, findMwesIt, type MweIndexIt } from "./mwe";
import { findPrioritiesIt } from "./priority";
import { FALSE_FRIENDS_IT_ES } from "./priority-list";
import { tokenizeIt } from "./tokenize";

const BEFORE_NOUN = new Set(
  `il i gli un uno una un' del dello della dell' dei degli delle al allo alla all' ai agli alle
   dal dallo dalla dall' dai dagli dalle nel nello nella nell' nei negli nelle sul sullo sulla sull'
   sui sugli sulle questo questa quest' questi queste quel quello quella quell' quei quegli quelle
   mio mia miei mie tuo tua tuoi tue suo sua suoi sue nostro nostra vostro vostra ogni qualche`.split(
    /\s+/,
  ),
);
const SUBJECT = new Set("io tu lui lei noi voi loro che chi non".split(" "));
const CAPITALISED = /^\p{Lu}/u;
/** Two close languages: a word that looks Spanish but is not is taught as a word of this level. */
const FALSE_FRIEND_LEVEL = "B1";

/** "la porta" is a door before it is "takes"; "mi porta" is the verb. */
function readingsIt(
  tokens: readonly Token[],
  index: number,
  lemma: (token: Token) => string,
  table: LemmaTableIt,
): string[] {
  const token = tokens[index];
  if (token === undefined) return [];
  if (index > 0 && token.afterPunctuation !== true && CAPITALISED.test(token.text))
    return [token.normal];
  const readings = [lemma(token), table.second.get(token.normal)].filter((l) => l !== undefined);
  const before = tokens[index - 1]?.normal ?? "";
  const isVerb = (word: string) => Number(isInfinitive(word));
  if (BEFORE_NOUN.has(before)) return readings.sort((a, b) => isVerb(a) - isVerb(b));
  const isAfterSubject = SUBJECT.has(before) || (isProclitic(before) && !/^l/.test(before));
  return isAfterSubject ? readings.sort((a, b) => isVerb(b) - isVerb(a)) : readings;
}

/** Italian pack over a frequency list and a table of forms (`parseLemmaTableIt`). */
export function italianPack(list: FrequencyList, table: LemmaTableIt): LanguagePack {
  let lemmaRanks: Map<string, number> | undefined;
  let mweIndex: MweIndexIt | undefined;
  const isListed = (word: string) => list.has(word);
  const lemma = (token: Token) => lemmatizeIt(token.normal, table, isListed);
  const findMwes = (tokens: readonly Token[]) => {
    mweIndex ??= buildMweIndexIt(table);
    return findMwesIt(mweIndex, tokens, tokens.map(lemma), table);
  };
  return {
    iso: "it",
    tokenize: tokenizeIt,
    lemma,
    readings: (tokens, index) => readingsIt(tokens, index, lemma, table),
    findMwes,
    findPriorities: (tokens, nativeLang) =>
      findPrioritiesIt({ tokens, lemmas: tokens.map(lemma), table }, findMwes(tokens), nativeLang),
    frequencyRank(word) {
      lemmaRanks ??= rankByLemma(list, (w) => lemmatizeIt(w, table, isListed));
      return lemmaRanks.get(word);
    },
    ownLevel(word) {
      if (table.transparent.has(word)) return "A1";
      return FALSE_FRIENDS_IT_ES.has(word) ? FALSE_FRIEND_LEVEL : undefined;
    },
    categories: [
      "phrasal-verb",
      "irregular-verb",
      "idiom",
      "slang",
      "false-friend",
      "tense-pattern",
    ],
  };
}

/** Lemma → best rank among its forms ("sono" ranks "essere"). */
function rankByLemma(list: FrequencyList, lemmaOf: (word: string) => string): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const [word, rank] of [...list].sort((a, b) => a[1] - b[1])) {
    const lemma = lemmaOf(word);
    if (!ranks.has(lemma)) ranks.set(lemma, rank);
  }
  return ranks;
}

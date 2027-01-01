// Words and expressions worth learning before a film: the ones the learner probably does not know,
// most repeated first.
import type { Cue, Lexeme } from "@lumiglot/core";
import type { Dictionary } from "./dictionary/format";
import { CEFR_RANK_CUTOFF, type CefrLevel } from "./frequency";
import { type GlossaryItem, glossaryItems } from "./glossary";
import { lemmaKey } from "./known-words";
import { isAboveLevelByLemma } from "./level";
import type { LanguagePack } from "./pack";

export interface KeyWord extends GlossaryItem {
  /** The first line it is said in. */
  cue: Cue;
  /** In how many lines it is said. */
  lines: number;
}

export interface KeyWordLearner {
  level: CefrLevel;
  /** Stored lexemes of the film's language, keyed by `lemmaKey` (see `lexemeMap`). */
  lexemes: ReadonlyMap<string, Pick<Lexeme, "status">>;
  /** Words and expressions already saved, as written or as lemma, in `lemmaKey` form. */
  saved: ReadonlySet<string>;
}

export const KEY_WORDS = 10;
/** On top of the words: an expression never takes the place of a word. */
export const KEY_EXPRESSIONS = 5;

const CAPITALISED = /^\p{Lu}/u;

/** What the learner told us about a word wins over the guess by level; names are left out. */
function unknownTest(pack: LanguagePack, { level, lexemes }: KeyWordLearner) {
  return (word: string): boolean => {
    const token = pack.tokenize(word)[0];
    if (token === undefined || CAPITALISED.test(word)) return false;
    const stored = [pack.lemma(token), token.normal].map((key) => lexemes.get(lemmaKey(key)));
    if (stored.some((row) => row?.status === "known" || row?.status === "ignored")) return false;
    if (stored.some((row) => row?.status === "learning")) return true;
    return isAboveLevelByLemma(word, pack, level);
  };
}

/** Rarest last: words by frequency, expressions by level. */
function rarity(word: KeyWord, pack: LanguagePack): number {
  if (word.level !== undefined) return CEFR_RANK_CUTOFF[word.level];
  return pack.frequencyRank(word.key) ?? Number.MAX_SAFE_INTEGER;
}

/**
 * Up to `size` words and `expressions` expressions of `cues` to learn before watching, in the order
 * the film says them. Chosen by how many lines they are in, then by how common they are. Only those with a meaning in the dictionary; known, ignored and saved ones are left out. Pure.
 */
export function keyWords(
  cues: readonly Cue[],
  pack: LanguagePack,
  dictionary: Dictionary,
  learner: KeyWordLearner,
  size = KEY_WORDS,
  expressions = KEY_EXPRESSIONS,
): KeyWord[] {
  const isUnknown = unknownTest(pack, learner);
  const found = new Map<string, KeyWord>();
  for (const cue of cues) {
    for (const item of glossaryItems(cue.text, pack, dictionary, isUnknown, learner.level)) {
      const seen = found.get(item.key);
      if (seen) seen.lines += 1;
      else found.set(item.key, { ...item, cue, lines: 1 });
    }
  }
  const isNew = ({ key, surface }: KeyWord) => {
    const status = learner.lexemes.get(lemmaKey(key))?.status;
    if (status === "known" || status === "ignored") return false;
    return ![key, surface].some((form) => learner.saved.has(lemmaKey(form)));
  };
  const fresh = [...found.values()].filter(isNew);
  const best = (kind: KeyWord["kind"], count: number) =>
    fresh
      .filter((word) => word.kind === kind)
      .sort((a, b) => b.lines - a.lines || rarity(a, pack) - rarity(b, pack))
      .slice(0, count);
  return [...best("word", size), ...best("expression", expressions)].sort(
    (a, b) => a.cue.startMs - b.cue.startMs,
  );
}

// Glossary strip (M7b-T1): the few most recent above-level words (or expressions) of the film,
// each with a short dictionary gloss. Pure: the UI only feeds lines in and renders the result.
import { type Dictionary, type DictionarySense, lookupDictionary } from "./dictionary/format";
import { expressionText, isExpressionToLearn } from "./expressions";
import type { CefrLevel } from "./frequency";
import type { LanguagePack } from "./pack";

export interface GlossaryItem {
  /** Dictionary key (lemma or expression); identifies the item for de-duplication. */
  key: string;
  /** The word or expression as written in the line, for display. */
  surface: string;
  /** Short gloss ("correr, huir"); never empty. */
  gloss: string;
  kind: "word" | "expression";
  /** Of an expression that has one. */
  level?: CefrLevel;
}

/** How many items the strip keeps. */
export const GLOSSARY_SIZE = 2;
const MAX_GLOSSES = 3;

/**
 * First glosses of the first senses, without repeats; falls back to the English definition.
 * `skip` lists forms of the word itself (surface, lemma): a "meaning" equal to one of them says nothing.
 */
export function shortGloss(
  senses: readonly DictionarySense[],
  skip: readonly string[] = [],
): string {
  const same = new Set(skip.map((word) => word.toLowerCase()));
  const glosses = senses.flatMap(([, g]) => g).filter((gloss) => !same.has(gloss.toLowerCase()));
  const unique = [...new Set(glosses)].slice(0, MAX_GLOSSES);
  if (unique.length > 0) return unique.join(", ");
  return senses.flatMap(([, , defs]) => defs)[0] ?? "";
}

const VERB_FORM = /(?:ed|ing)$/;

/** "stretched" is the verb: its meanings go before those of the noun "stretch". */
function verbFirst(
  senses: readonly DictionarySense[],
  word: string,
  lemma: string,
): readonly DictionarySense[] {
  if (word === lemma || !VERB_FORM.test(word)) return senses;
  const isVerb = ([pos]: DictionarySense) => pos === "v";
  return [...senses.filter(isVerb), ...senses.filter((sense) => !isVerb(sense))];
}

/**
 * Items a line adds to the strip, in reading order. A word enters when `isHard` says so and the
 * dictionary has a gloss for its lemma; a hard word of a known expression that has a gloss
 * counts as that expression once. With `level`, so does every expression to learn at it, however
 * easy its words. Words without a gloss are skipped; repeats collapse.
 */
export function glossaryItems(
  line: string,
  pack: LanguagePack,
  dictionary: Dictionary,
  isHard: (word: string) => boolean,
  level?: CefrLevel,
): GlossaryItem[] {
  const tokens = pack.tokenize(line);
  const mwes = pack.findMwes(tokens).flatMap((mwe) => {
    const senses = lookupDictionary(dictionary, mwe.canonical);
    const toLearn = level !== undefined && isExpressionToLearn(mwe, level);
    return senses === undefined ? [] : [{ mwe, senses, toLearn }];
  });
  const items: GlossaryItem[] = [];
  const seen = new Set<string>();
  const add = (item: GlossaryItem) => {
    if (item.gloss === "" || seen.has(item.key)) return;
    seen.add(item.key);
    items.push(item);
  };
  tokens.forEach((token, index) => {
    const phrase = mwes.find(({ mwe }) => mwe.parts.includes(index));
    if (!phrase?.toLearn && !isHard(token.text)) return;
    if (phrase !== undefined) {
      const { mwe, senses } = phrase;
      const surface = expressionText(line, tokens, mwe);
      add({
        key: mwe.canonical,
        surface,
        gloss: shortGloss(senses, [mwe.canonical, surface]),
        kind: "expression",
        ...(mwe.level === undefined ? {} : { level: mwe.level }),
      });
      return;
    }
    const lemma = pack.lemma(token);
    const senses = lookupDictionary(dictionary, lemma);
    if (senses !== undefined) {
      add({
        key: lemma,
        surface: token.text,
        gloss: shortGloss(verbFirst(senses, token.normal, lemma), [lemma, token.text]),
        kind: "word",
      });
    }
  });
  return items;
}

/**
 * Strip contents after `incoming` items arrive (oldest first): the newest `size` items, oldest
 * out first. An item already shown moves to the newest place instead of appearing twice.
 * Returns `current` itself when nothing changes.
 */
export function pushGlossary(
  current: readonly GlossaryItem[],
  incoming: readonly GlossaryItem[],
  size = GLOSSARY_SIZE,
): readonly GlossaryItem[] {
  let next = current;
  for (const item of incoming) {
    next = [...next.filter((shown) => shown.key !== item.key), item];
  }
  next = next.slice(-size);
  const same = next.length === current.length && next.every((item, i) => item === current[i]);
  return same ? current : next;
}

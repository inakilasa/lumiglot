// Finds priority-category items in a tokenised French line: irregular verbs, tenses made of two
// words, slang, false friends with Spanish and idioms.
import type { Mwe, PrioritySpan } from "../pack";
import type { Token } from "../token";
import {
  FALSE_FRIENDS_FR_ES,
  IRREGULAR_PARTICIPLES_FR,
  IRREGULAR_VERBS_FR,
  SLANG_FR,
} from "./priority-list";

interface Line {
  tokens: readonly Token[];
  lemmas: readonly string[];
}

const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
const VERB = /(?:er|ir|re|oir)$/;
const INFINITIVE = /(?:[^è]er|ir|[^è]re|oir)$/;
const REGULAR_PARTICIPLE = /(?:é|i|u)e?s?$/;
/** Between an auxiliary and its verb: "je n'ai PAS ENCORE vu", "as-TU vu". */
const BETWEEN = words(
  `pas plus jamais rien encore déjà toujours bien mal trop tout tous vraiment même juste aussi
   beaucoup peut-être je tu il elle on nous vous ils elles`,
);
/** Object pronouns before an infinitive: "je vais LE faire". */
const PRONOUNS = words("me te se nous vous le la les lui leur y en m' t' s' l'");
const MAX_BETWEEN = 3;
/** Participles that take "être"; with the others "être" + participle is a state ("c'est fini"). */
const WITH_ETRE = words(
  `allé arrivé descendu devenu entré monté mort né parti passé rentré resté retourné revenu
   sorti tombé venu reparti remonté redescendu redevenu parvenu`,
);

const PRESENT = words("ai as a avons avez ont suis es est sommes êtes sont");
const IMPERFECT = words(`avais avait avions aviez avaient étais était étions étiez étaient`);
const CONDITIONAL = words(
  "aurais aurait aurions auriez auraient serais serait serions seriez seraient",
);
const FUTURE = words("aurai auras aura aurons aurez auront serai seras sera serons serez seront");
const GOING = words("vais vas va allons allez vont");
const COMING = words("viens vient venons venez viennent");

function compoundTense(auxiliary: string): string | undefined {
  if (PRESENT.has(auxiliary)) return "passé composé";
  if (IMPERFECT.has(auxiliary)) return "plus-que-parfait";
  if (CONDITIONAL.has(auxiliary)) return "conditionnel passé";
  return FUTURE.has(auxiliary) ? "futur antérieur" : undefined;
}

const toMasculine = (word: string) => word.replace(/(?<=[tséiu])(?:es?|s)$/, "");

function isParticiple(line: Line, i: number): boolean {
  const word = line.tokens[i]?.normal ?? "";
  const lemma = line.lemmas[i] ?? "";
  const masculine = toMasculine(word);
  if (WITH_ETRE.has(masculine)) return true;
  if (IRREGULAR_PARTICIPLES_FR.has(word) || IRREGULAR_PARTICIPLES_FR.has(masculine)) return true;
  return lemma !== word && VERB.test(lemma) && REGULAR_PARTICIPLE.test(word);
}

/** First token from `from` that passes `test`, jumping over the words in `skip`. */
function findAfter(
  line: Line,
  from: number,
  skip: ReadonlySet<string>,
  test: (i: number) => boolean,
): number | undefined {
  for (let i = from; i <= from + MAX_BETWEEN; i++) {
    const token = line.tokens[i];
    if (token === undefined || token.afterPunctuation) return undefined;
    if (test(i)) return i;
    if (!skip.has(token.normal)) return undefined;
  }
  return undefined;
}

function tenseAt(line: Line, i: number): { end: number; note: string } | undefined {
  const word = line.tokens[i]?.normal ?? "";
  const tense = compoundTense(word);
  if (tense !== undefined) {
    const p = findAfter(line, i + 1, BETWEEN, (at) => isParticiple(line, at));
    if (p === undefined) return undefined;
    const isReflexive = PRONOUNS.has(line.tokens[i - 1]?.normal ?? "");
    const needsCheck = line.lemmas[i] === "être" && !isReflexive;
    const participle = toMasculine(line.tokens[p]?.normal ?? "");
    return needsCheck && !WITH_ETRE.has(participle) ? undefined : { end: p, note: tense };
  }
  const isInfinitive = (at: number) => {
    const normal = line.tokens[at]?.normal ?? "";
    return INFINITIVE.test(normal) && line.lemmas[at] === normal;
  };
  if (GOING.has(word)) {
    const skip = new Set([...PRONOUNS, ...BETWEEN]);
    const end = findAfter(line, i + 1, skip, isInfinitive);
    return end === undefined ? undefined : { end, note: "futur proche" };
  }
  if (COMING.has(word) && line.lemmas[i + 1] === "de") {
    const end = findAfter(line, i + 2, PRONOUNS, isInfinitive);
    return end === undefined ? undefined : { end, note: "passé récent" };
  }
  return undefined;
}

function wordSpans({ tokens, lemmas }: Line, nativeLang: string): PrioritySpan[] {
  return tokens.flatMap((token, i) => {
    const lemma = lemmas[i] ?? token.normal;
    const span = { start: i, end: i + 1 };
    const spans: PrioritySpan[] = [];
    if (lemma !== token.normal && IRREGULAR_VERBS_FR.has(lemma)) {
      spans.push({ ...span, category: "irregular-verb", note: lemma });
    }
    if (SLANG_FR.has(token.normal)) spans.push({ ...span, category: "slang" });
    const meaning = nativeLang === "es" ? FALSE_FRIENDS_FR_ES.get(lemma) : undefined;
    if (meaning !== undefined) spans.push({ ...span, category: "false-friend", note: meaning });
    return spans;
  });
}

/** All priority-category items in a line, in reading order. */
export function findPrioritiesFr(
  line: Line,
  mwes: readonly Mwe[],
  nativeLang: string,
): PrioritySpan[] {
  const idioms = mwes.flatMap((m): PrioritySpan[] =>
    m.category === "idiom"
      ? [{ start: m.start, end: m.end, category: "idiom", note: m.canonical }]
      : [],
  );
  const tenses = line.tokens.flatMap((_, i): PrioritySpan[] => {
    const tense = tenseAt(line, i);
    return tense === undefined
      ? []
      : [{ start: i, end: tense.end + 1, category: "tense-pattern", note: tense.note }];
  });
  return [...idioms, ...wordSpans(line, nativeLang), ...tenses].sort(
    (a, b) => a.start - b.start || a.end - b.end,
  );
}

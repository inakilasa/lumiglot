// Finds priority-category items in a tokenised Italian line: irregular verbs, tenses made of two
// words, slang, false friends with Spanish and idioms.
import type { Mwe, PrioritySpan } from "../pack";
import { isInfinitive } from "./lemma";
import { FALSE_FRIENDS_IT_ES, IRREGULAR_VERBS_IT, SLANG_IT, WITH_ESSERE } from "./priority-list";
import { ADVERBS, type LineIt } from "./verb-group";

const MAX_BETWEEN = 3;
const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
const PARTICIPLE = /(?:[aiu]t|[rstl]t|s)[oaie]$/;
const TENSES: readonly (readonly [ReadonlySet<string>, string])[] = [
  [words("ho hai ha abbiamo avete hanno sono sei è siamo siete"), "passato prossimo"],
  [
    words("avevo avevi aveva avevamo avevate avevano ero eri era eravamo eravate erano"),
    "trapassato prossimo",
  ],
  [
    words(
      `avrei avresti avrebbe avremmo avreste avrebbero sarei saresti sarebbe saremmo sareste
       sarebbero`,
    ),
    "condizionale passato",
  ],
  [
    words("avrò avrai avrà avremo avrete avranno sarò sarai sarà saremo sarete saranno"),
    "futuro anteriore",
  ],
  [words("abbia abbiate abbiano sia siate siano"), "congiuntivo passato"],
  [
    words("avessi avesse avessimo aveste avessero fossi fosse fossimo foste fossero"),
    "congiuntivo trapassato",
  ],
];

/** The past of books and of the south, whose forms a learner does not recognise. */
const IRREGULAR_REMOTE = words(
  `fui fu fummo furono ebbi ebbe ebbero dissi disse dissero feci fece facemmo fecero vidi vide videro
   venni venne vennero misi mise misero risposi rispose risposero chiesi chiese chiesero scrissi
   scrisse scrissero lesse lessero seppi seppe seppero volli volle vollero stetti stette stettero
   diedi diede diedero conobbi conobbe conobbero nacque nacquero visse vissero presero rimasero
   tenne tennero cadde caddero corsero piacque bevve`,
);
function isPassatoRemoto(line: LineIt, i: number): boolean {
  const normal = line.tokens[i]?.normal ?? "";
  const verb = line.lemmas[i] ?? "";
  if (!isInfinitive(verb)) return false;
  const stem = verb.slice(0, -3);
  const ending = normal.startsWith(stem) ? normal.slice(stem.length) : "";
  return /^(?:ò|ì|[aei]rono)$/.test(ending) || IRREGULAR_REMOTE.has(normal);
}

/** First token from `from` that passes `test`, jumping over adverbs. */
function findAfter(line: LineIt, from: number, test: (i: number) => boolean): number | undefined {
  for (let i = from; i <= from + MAX_BETWEEN; i++) {
    const token = line.tokens[i];
    if (token === undefined || token.afterPunctuation) return undefined;
    if (test(i)) return i;
    if (!ADVERBS.has(token.normal)) return undefined;
  }
  return undefined;
}

const isReflexiveBefore = (line: LineIt, i: number) =>
  /^(?:[mtscv]i|se|me|te|ce|ve|s')$/.test(line.tokens[i - 1]?.normal ?? "");

function compoundAt(line: LineIt, i: number): { end: number; note: string } | undefined {
  const auxiliary = line.tokens[i]?.normal ?? "";
  const tense = TENSES.find(([forms]) => forms.has(auxiliary))?.[1];
  if (tense === undefined) return undefined;
  const verbOf = (at: number) =>
    // "stato" is listed as its own word, and as a form of "essere".
    line.tokens[at]?.normal.startsWith("stat")
      ? "stare"
      : (line.table.second.get(line.tokens[at]?.normal ?? "") ?? "");
  const isParticiple = (at: number) => {
    const normal = line.tokens[at]?.normal ?? "";
    return PARTICIPLE.test(normal) && [line.lemmas[at] ?? "", verbOf(at)].some(isInfinitive);
  };
  const end = findAfter(line, i + 1, isParticiple);
  if (end === undefined) return undefined;
  if (line.lemmas[i] !== "essere") return { end, note: tense };
  // With "essere", other verbs are a state or a passive: "la porta è chiusa".
  const moves = [line.lemmas[end] ?? "", verbOf(end)].some((verb) => WITH_ESSERE.has(verb));
  return moves || isReflexiveBefore(line, i) ? { end, note: `${tense} (con essere)` } : undefined;
}

function tenseAt(line: LineIt, i: number): { end: number; note: string } | undefined {
  if (isPassatoRemoto(line, i)) return { end: i, note: "passato remoto" };
  if (line.lemmas[i] !== "stare") return compoundAt(line, i);
  const end = findAfter(line, i + 1, (at) => /[ae]ndo$/.test(line.tokens[at]?.normal ?? ""));
  return end === undefined ? compoundAt(line, i) : { end, note: "stare + gerundio" };
}

function wordSpans({ tokens, lemmas, table }: LineIt, nativeLang: string): PrioritySpan[] {
  return tokens.flatMap((token, i) => {
    const lemma = lemmas[i] ?? token.normal;
    const span = { start: i, end: i + 1 };
    const spans: PrioritySpan[] = [];
    if (lemma !== token.normal && IRREGULAR_VERBS_IT.has(lemma))
      spans.push({ ...span, category: "irregular-verb", note: lemma });
    if (SLANG_IT.has(token.normal)) spans.push({ ...span, category: "slang" });
    // "un successo", though "successo" is first a form of "succedere".
    const isOther = table.second.get(token.normal) === token.normal;
    const deceives =
      FALSE_FRIENDS_IT_ES.get(lemma) ?? FALSE_FRIENDS_IT_ES.get(isOther ? token.normal : "");
    const meaning = nativeLang === "es" ? deceives : undefined;
    if (meaning !== undefined) spans.push({ ...span, category: "false-friend", note: meaning });
    return spans;
  });
}

/** All priority-category items in a line, in reading order. */
export function findPrioritiesIt(
  line: LineIt,
  mwes: readonly Mwe[],
  nativeLang: string,
): PrioritySpan[] {
  const expressions = mwes.flatMap((m): PrioritySpan[] =>
    m.category === "idiom" || m.category === "phrasal-verb"
      ? [{ start: m.start, end: m.end, category: m.category, note: m.canonical }]
      : [],
  );
  const tenses = line.tokens.flatMap((_, i): PrioritySpan[] => {
    const tense = tenseAt(line, i);
    return tense === undefined
      ? []
      : [{ start: i, end: tense.end + 1, category: "tense-pattern", note: tense.note }];
  });
  return [...expressions, ...wordSpans(line, nativeLang), ...tenses].sort(
    (a, b) => a.start - b.start || a.end - b.end,
  );
}

// Finds priority-category items in a tokenised Spanish line: irregular verbs, compound tenses, the
// subjunctive, slang, false friends with English and idioms.
import type { Mwe, PrioritySpan } from "../pack";
import { isInfinitive } from "./lemma";
import { FALSE_FRIENDS_ES_EN, IRREGULAR_VERBS_ES, SLANG_ES } from "./priority-list";
import { subjunctiveOf } from "./subjunctive";
import { ADVERBS, isGerundAt, type LineEs } from "./verb-group";

const MAX_BETWEEN = 3;
const MAX_TO_TRIGGER = 5;
const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
const PARTICIPLE = /(?:[aií]d|ch|[srp]t|est|ert|eít)o$/;
const TENSES: readonly (readonly [ReadonlySet<string>, string])[] = [
  [words("he has ha hemos habéis han"), "pretérito perfecto"],
  [words("había habías habíamos habíais habían"), "pluscuamperfecto"],
  [words("habré habrás habrá habremos habréis habrán"), "futuro perfecto"],
  [words("habría habrías habríamos habríais habrían"), "condicional compuesto"],
  [words("haya hayas hayamos hayáis hayan"), "perfecto de subjuntivo"],
  [
    words(
      `hubiera hubieras hubiéramos hubierais hubieran hubiese hubieses hubiésemos hubieseis
       hubiesen`,
    ),
    "pluscuamperfecto de subjuntivo",
  ],
];
/** What asks for a subjunctive: without it, "hable" and "venga" are orders. */
const TRIGGERS = words("que ojalá cuando aunque quizá quizás donde como mientras quien no");

interface TenseAt {
  end: number;
  note: string;
}

/** First token from `from` that passes `test`, jumping over adverbs. */
function findAfter(line: LineEs, from: number, test: (i: number) => boolean): number | undefined {
  for (let i = from; i <= from + MAX_BETWEEN; i++) {
    const token = line.tokens[i];
    if (token === undefined || token.afterPunctuation) return undefined;
    if (test(i)) return i;
    if (!ADVERBS.has(token.normal)) return undefined;
  }
  return undefined;
}

function hasTrigger(line: LineEs, i: number): boolean {
  for (let at = i - 1; at >= Math.max(0, i - MAX_TO_TRIGGER); at--) {
    if (line.tokens[at + 1]?.afterPunctuation) return false;
    if (TRIGGERS.has(line.tokens[at]?.normal ?? "")) return true;
  }
  return false;
}

function subjunctiveAt(line: LineEs, i: number): TenseAt | undefined {
  const verb = line.lemmas[i] ?? "";
  if (!isInfinitive(verb)) return undefined;
  const note = subjunctiveOf(line.tokens[i]?.normal ?? "", verb);
  const isSure = note === "imperfecto de subjuntivo" || hasTrigger(line, i);
  return note !== undefined && isSure ? { end: i, note } : undefined;
}

function tenseAt(line: LineEs, i: number): TenseAt | undefined {
  const normal = line.tokens[i]?.normal ?? "";
  const compound = TENSES.find(([forms]) => forms.has(normal))?.[1];
  if (compound !== undefined) {
    const isParticiple = (at: number) => PARTICIPLE.test(line.tokens[at]?.normal ?? "");
    const end = findAfter(line, i + 1, isParticiple);
    if (end !== undefined) return { end, note: compound };
  }
  if (line.lemmas[i] === "estar") {
    const end = findAfter(line, i + 1, (at) => isGerundAt(line, at));
    if (end !== undefined) return { end, note: "estar + gerundio" };
  }
  return subjunctiveAt(line, i);
}

function wordSpans({ tokens, lemmas, table }: LineEs, nativeLang: string): PrioritySpan[] {
  return tokens.flatMap((token, i) => {
    const lemma = lemmas[i] ?? token.normal;
    const span = { start: i, end: i + 1 };
    const spans: PrioritySpan[] = [];
    if (lemma !== token.normal && IRREGULAR_VERBS_ES.has(lemma))
      spans.push({ ...span, category: "irregular-verb", note: lemma });
    if (SLANG_ES.has(token.normal)) spans.push({ ...span, category: "slang" });
    const other = table.second.get(token.normal);
    const deceives =
      FALSE_FRIENDS_ES_EN.get(lemma) ??
      FALSE_FRIENDS_ES_EN.get(token.normal) ??
      FALSE_FRIENDS_ES_EN.get(other !== undefined && !isInfinitive(other) ? other : "");
    if (nativeLang === "en" && deceives !== undefined)
      spans.push({ ...span, category: "false-friend", note: deceives });
    return spans;
  });
}

/** All priority-category items in a line, in reading order. */
export function findPrioritiesEs(
  line: LineEs,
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

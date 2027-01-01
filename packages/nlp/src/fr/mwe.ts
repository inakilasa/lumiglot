// French multi-word expression finder: lemma patterns with reflexive pronouns, short gaps and the
// small words French puts inside an expression ("j'ai PAS envie de", "je me SUIS rendu compte").
import type { Mwe } from "../pack";
import type { Token } from "../token";
import { isFormOfErVerb } from "./lemma";
import { EXPRESSIONS_FR, type ExpressionFr } from "./mwe-list";
import { tokenizeFr } from "./tokenize";

type Element =
  | { kind: "word"; normal: string; lemma: string }
  | { kind: "reflexive" | "joined-reflexive" | "gap" };

interface Pattern {
  expression: ExpressionFr;
  elements: readonly Element[];
  /** Words the pattern needs; longer expressions win overlaps. */
  weight: number;
}

interface Line {
  tokens: readonly Token[];
  lemmas: readonly string[];
}

const MAX_GAP = 3;
const MAX_FILLERS = 3;
const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
const REFLEXIVES = words("me te se nous vous m' t' s'");
const JOINED_REFLEXIVES = words("toi t' vous nous");
/** Who does what the words after it say; "il faut" has nobody. */
const SUBJECTS = words("je j' tu il elle on nous vous ils elles ça ce c' moi");
const CLAUSE_STARTS = words("que qu' qui si quand et mais ou");
/** "trompez-vous" is mostly a question; these are mostly orders. */
const ORDERS = words("dépêcher calmer taire asseoir lever réveiller détendre débrouiller aller");
const FILLERS = words(
  `pas plus jamais vraiment trop très tellement bien toujours encore déjà peu même rien
   complètement totalement sûrement si aussi assez juste tous toutes
   je tu il elle on nous vous ils elles ce`,
);
const NEGATIVES = words("pas plus jamais rien personne aucun aucune guère point");
const GAP_STOPPERS = words("que qu' qui quand et ou mais si où ne n' comme parce");

function toElements(pattern: string, lemma: (word: string) => string): Element[] {
  return pattern.split(" … ").flatMap((piece, i): Element[] => {
    const elements = tokenizeFr(piece).map(
      (token): Element =>
        token.index === 0 && i === 0 && /^(?:se|s')$/.test(token.normal)
          ? { kind: "reflexive" }
          : { kind: "word", normal: token.normal, lemma: lemma(token.normal) },
    );
    return i === 0 ? elements : [{ kind: "gap" }, ...elements];
  });
}

/** "lève-toi": the same expression with its pronoun after the verb. */
function asOrder(elements: readonly Element[]): Element[] | undefined {
  const at = elements.findIndex((e) => e.kind === "word" && /(?:er|ir|re|oir)$/.test(e.lemma));
  const verb = elements[at];
  if (elements[0]?.kind !== "reflexive" || verb === undefined) return undefined;
  const between = elements.slice(1, at);
  return [verb, { kind: "joined-reflexive" }, ...between, ...elements.slice(at + 1)];
}

/** Patterns indexed by the lemma of their first word. */
export type MweIndexFr = ReadonlyMap<string, readonly Pattern[]>;

export function buildMweIndexFr(lemma: (word: string) => string): MweIndexFr {
  const index = new Map<string, Pattern[]>();
  const add = (key: string, pattern: Pattern) =>
    index.set(key, [...(index.get(key) ?? []), pattern]);
  for (const expression of EXPRESSIONS_FR) {
    const elements = toElements(expression.pattern, lemma);
    const weight = elements.filter((e) => e.kind !== "gap").length;
    for (const option of [elements, asOrder(elements)]) {
      const first = option?.[0];
      if (option === undefined || first === undefined) continue;
      const pattern = { expression, elements: option, weight };
      const keys = first.kind === "word" ? [first.lemma, first.normal] : ["se"];
      for (const key of new Set(keys)) add(key, pattern);
    }
  }
  return index;
}

function isWordAt(el: Extract<Element, { kind: "word" }>, line: Line, i: number): boolean {
  const normal = line.tokens[i]?.normal;
  if (normal === undefined) return false;
  if (normal === el.normal || line.lemmas[i] === el.lemma) return true;
  if (el.lemma === "de" && (normal === "du" || normal === "des")) return true;
  if (el.lemma === "à" && (normal === "au" || normal === "aux")) return true;
  return isFormOfErVerb(normal, el.lemma);
}

/** The subject pronoun of the clause the pronoun at `i` is in: the last one before it, or "t'appelles-tu". */
function subjectOf(line: Line, i: number): string | undefined {
  if (line.tokens.slice(i + 1, i + 3).some((token) => token.normal === "tu")) return "tu";
  for (let at = i; at > 0 && line.tokens[at]?.afterPunctuation !== true; at--) {
    const normal = line.tokens[at - 1]?.normal ?? "";
    if (CLAUSE_STARTS.has(normal)) return normal === "qui" ? "qui" : undefined;
    if (normal === "il" && line.lemmas[at] === "falloir") return undefined;
    if (SUBJECTS.has(normal)) return normal === "j'" ? "je" : normal;
  }
  return undefined;
}

/** Whether the pronoun at `i` is its verb's own subject: "je me lève", not "tu me lèves". */
function isReflexiveAt(line: Line, i: number): boolean {
  const normal = line.tokens[i]?.normal ?? "";
  if (!REFLEXIVES.has(normal)) return false;
  if (normal === "se" || normal === "s'") return true;
  if (normal === "nous" || normal === "vous") return line.tokens[i - 1]?.normal === normal;
  const subject = subjectOf(line, i);
  if (normal === "me" || normal === "m'") return subject === "je";
  // Without a subject it is an order or an infinitive: "ne te fâche pas", "arrête de te plaindre".
  return subject === undefined || subject === "tu";
}

function matches(el: Element, line: Line, i: number): boolean {
  if (el.kind === "word") return isWordAt(el, line, i);
  const normal = line.tokens[i]?.normal ?? "";
  if (el.kind === "reflexive") return isReflexiveAt(line, i);
  if (el.kind !== "joined-reflexive" || !JOINED_REFLEXIVES.has(normal)) return false;
  return normal === "toi" || normal === "t'" || ORDERS.has(line.lemmas[i - 1] ?? "");
}

/** Where the next element may start: here, or after the words the expression lets in. */
function starts(line: Line, from: number, before: Element | undefined, isGap: boolean): number[] {
  const out = [from];
  const isAfterNe = before?.kind === "word" && before.lemma === "ne";
  for (let i = from; out.length <= (isGap ? MAX_GAP : MAX_FILLERS); i++) {
    const normal = line.tokens[i]?.normal;
    if (normal === undefined) break;
    const isAuxiliary = before?.kind === "reflexive" && line.lemmas[i] === "être";
    const fits = isGap
      ? !GAP_STOPPERS.has(normal) && !(isAfterNe && NEGATIVES.has(normal))
      : isAuxiliary || FILLERS.has(normal);
    if (!fits) break;
    out.push(i + 1);
  }
  return before === undefined ? [from] : out;
}

/** Tokens of the shortest match of `elements` from token `i`, or undefined. */
function matchFrom(
  elements: readonly Element[],
  line: Line,
  i: number,
  before?: Element,
): number[] | undefined {
  const isGap = elements[0]?.kind === "gap";
  const [el, ...rest] = isGap ? elements.slice(1) : elements;
  if (el === undefined) return [];
  for (const at of starts(line, i, before, isGap)) {
    if (!matches(el, line, at)) continue;
    const tail = matchFrom(rest, line, at + 1, el);
    if (tail !== undefined) return [at, ...tail];
  }
  return undefined;
}

/** "Allez-vous-en !" ends there; "comment allez-vous en France ?" goes on. */
function isQuestionAboutPlace(line: Line, parts: readonly number[]): boolean {
  const last = parts.at(-1) ?? 0;
  const next = line.tokens[last + 1];
  return (
    line.tokens[last]?.normal === "en" &&
    line.tokens[last - 1]?.normal === "vous" &&
    next !== undefined &&
    next.afterPunctuation !== true
  );
}

function crossesPunctuation(line: Line, start: number, end: number): boolean {
  return line.tokens.slice(start + 1, end).some((t) => t.afterPunctuation === true);
}

type Candidate = Mwe & { weight: number };

function candidatesAt(index: MweIndexFr, line: Line, start: number): Candidate[] {
  const normal = line.tokens[start]?.normal ?? "";
  const keys = new Set([line.lemmas[start] ?? "", normal]);
  if (REFLEXIVES.has(normal)) keys.add("se");
  // "couche" read as a noun must still open "couche-toi".
  if (/[ez]$/.test(normal)) keys.add(`${normal.replace(/(?:e|ez)$/, "")}er`);
  const patterns = new Set([...keys].flatMap((key) => index.get(key) ?? []));
  return [...patterns].flatMap(({ expression, elements, weight }) => {
    const parts = matchFrom(elements, line, start);
    const end = (parts?.at(-1) ?? start) + 1;
    if (parts === undefined || crossesPunctuation(line, start, end)) return [];
    if (isQuestionAboutPlace(line, parts)) return [];
    const { canonical, level, kind: category } = expression;
    return [{ start, end, canonical, category, level, parts, weight }];
  });
}

/** Non-overlapping expressions of a line, longest first on overlap, returned in line order. */
export function findMwesFr(
  index: MweIndexFr,
  tokens: readonly Token[],
  lemmas: readonly string[],
): Mwe[] {
  const line = { tokens, lemmas };
  const ranked = tokens
    .flatMap((_, start) => candidatesAt(index, line, start))
    .sort((a, b) => b.weight - a.weight || a.start - b.start || a.end - b.end);
  const taken: Mwe[] = [];
  for (const { weight: _weight, ...mwe } of ranked) {
    if (taken.every((t) => mwe.end <= t.start || mwe.start >= t.end)) taken.push(mwe);
  }
  return taken.sort((a, b) => a.start - b.start);
}

// Spanish multi-word expression finder: fixed phrases as they are written, and verbs in any form
// with the pronouns that make them mean something else ("arreglárselas", "se me ha ido la cabeza").
import type { FormTable } from "../form-table";
import type { Mwe } from "../pack";
import type { Token } from "../token";
import { isClitic } from "./clitics";
import { type Element, type Pattern, toPattern } from "./mwe-pattern";
import {
  ADVERBS,
  type CliticAt,
  isGerundAt,
  isInfinitiveAt,
  isReflexive,
  type LineEs,
  type VerbGroup,
  verbGroupAt,
  verbsAt,
} from "./verb-group";

const MAX_GAP = 3;
const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
/** "tengo MUCHA hambre", "no tengo NI idea": what fits between the words of an expression. */
const FILLERS = words(
  `yo tú él ella usted nosotros nosotras vosotros vosotras ellos ellas ustedes vos mucho mucha muchos
   muchas muchísimo muchísima tanto tanta tantos tantas poco poca demasiado demasiada bastante tan un
   una gran buen buena mi tu su todo toda así algo aquí ahí allí`,
);
const GAP_STOPPERS = words("que quien y pero o si cuando porque donde no ni como mientras");
const POSSESSIVES = words("mi mis tu tus su sus nuestro nuestra vuestro vuestra");
const ONESELF = words("mí ti sí nosotros vosotros");
const DATIVES = words("me te le nos os les");
/** The same preposition, alone or joined to an article or a pronoun. */
const PREPOSITIONS: Readonly<Partial<Record<string, RegExp>>> = {
  a: /^al?$/,
  de: /^del?$/,
  con: /^con(?:migo|tigo|sigo)?$/,
};

/** Patterns by the lemma of their verb or, if fixed, by their first word. */
export interface MweIndexEs {
  verbs: ReadonlyMap<string, readonly Pattern[]>;
  fixed: ReadonlyMap<string, readonly Pattern[]>;
}

export function buildMweIndexEs(table: FormTable): MweIndexEs {
  const verbs = new Map<string, Pattern[]>();
  const fixed = new Map<string, Pattern[]>();
  for (const expression of table.expressions) {
    const pattern = toPattern(expression, table);
    const first = pattern.rest[0];
    const index = pattern.verb ? verbs : fixed;
    const key = pattern.verb?.lemma ?? (first?.kind === "word" ? first.normal : "");
    const same = index.get(key);
    if (same) same.push(pattern);
    else index.set(key, [pattern]);
  }
  return { verbs, fixed };
}

function isWordAt(
  el: Extract<Element, { kind: "word" }>,
  line: LineEs,
  i: number,
  isLast: boolean,
) {
  const normal = line.tokens[i]?.normal;
  if (normal === undefined) return false;
  if (normal === el.normal) return true;
  // "quedarse dormido" is "se quedó dormida", and not "se quedó durmiendo".
  const isForm = !/[dt]o$/.test(el.normal) || /[^n][dt][ao]s?$/.test(normal);
  if (el.isFlexible && isForm && line.lemmas[i] === el.lemma) return true;
  // "por su cuenta" is also "por mi cuenta", but "mi vida" is never "su vida".
  if (el.normal === "su") return POSSESSIVES.has(normal);
  if (el.normal === "sí") return ONESELF.has(normal);
  return isLast && Object.hasOwn(PREPOSITIONS, el.normal)
    ? PREPOSITIONS[el.normal]?.test(normal) === true
    : false;
}

/** Where the next word may be: here, or after the words an expression lets in. */
function starts(line: LineEs, from: number, isGap: boolean, hasVerb: boolean): number[] {
  const out = [from];
  for (let i = from; out.length <= MAX_GAP; i++) {
    const normal = line.tokens[i]?.normal;
    if (normal === undefined || (i > from && line.tokens[i]?.afterPunctuation)) break;
    const fits = isGap
      ? !GAP_STOPPERS.has(normal)
      : hasVerb && (ADVERBS.has(normal) || FILLERS.has(normal) || isClitic(normal));
    if (!fits) break;
    out.push(i + 1);
  }
  return out;
}

/** Tokens of the shortest match of `elements` from token `i`, or undefined. */
function matchFrom(
  elements: readonly Element[],
  line: LineEs,
  i: number,
  hasVerb: boolean,
): number[] | undefined {
  const isGap = elements[0]?.kind === "gap";
  const [el, ...rest] = isGap ? elements.slice(1) : elements;
  if (el === undefined) return [];
  for (const at of starts(line, i, isGap, hasVerb)) {
    if (el.kind === "verb-ahead") {
      if (el.isGerund ? isGerundAt(line, at) : isInfinitiveAt(line, at)) return [];
      continue;
    }
    if (el.kind !== "word" || !isWordAt(el, line, at, rest.length === 0)) continue;
    const tail = matchFrom(rest, line, at + 1, hasVerb);
    if (tail !== undefined) return [at, ...tail];
  }
  return undefined;
}

/** The pronouns of the line that are those of the pattern; undefined if one is missing. */
function findClitics(pattern: Pattern, group: VerbGroup): CliticAt[] | undefined {
  const out: CliticAt[] = [];
  for (const wanted of pattern.verb?.clitics ?? []) {
    const found = group.clitics.find((c) => {
      if (out.includes(c)) return false;
      if (wanted === "se") return isReflexive(c.clitic, group, pattern.verb?.lemma ?? "");
      return wanted === "le" ? DATIVES.has(c.clitic) : c.clitic === wanted;
    });
    if (found === undefined) return undefined;
    out.push(found);
  }
  return out;
}

/** "se va a casar", "me vuelvo a dormir": the pronoun belongs to the verb that comes next. */
function onlyHelps({ verb, rest }: Pattern, line: LineEs, head: number): boolean {
  if (rest.length > 0 || !(verb?.lemma === "ir" || verb?.lemma === "volver")) return false;
  return (
    (line.tokens[head + 1]?.normal === "a" && isInfinitiveAt(line, head + 2)) ||
    isGerundAt(line, head + 1)
  );
}

function verbCandidate(pattern: Pattern, line: LineEs, head: number, group: VerbGroup) {
  const negation = pattern.verb?.isNegative ? group.negation : undefined;
  if (pattern.verb?.isNegative && negation === undefined) return undefined;
  const clitics = findClitics(pattern, group);
  if (clitics === undefined || onlyHelps(pattern, line, head)) return undefined;
  const tail = matchFrom(pattern.rest, line, head + 1, true);
  if (tail === undefined) return undefined;
  const parts = new Set([...clitics.map((c) => c.token), head, ...tail]);
  if (negation !== undefined) parts.add(negation);
  return [...parts].sort((a, b) => a - b);
}

/** "da igual" as written says more than "dar igual". */
type Candidate = Mwe & { weight: number; size: number; isFixed: boolean };

function candidatesAt(index: MweIndexEs, line: LineEs, i: number): Candidate[] {
  const verbal = verbsAt(line, i).flatMap((verb) => index.verbs.get(verb) ?? []);
  const group = verbal.length > 0 ? verbGroupAt(line, i) : undefined;
  const found = [
    ...verbal.map((p) => [p, group && verbCandidate(p, line, i, group)] as const),
    ...(index.fixed.get(line.tokens[i]?.normal ?? "") ?? []).map(
      (p) => [p, matchFrom(p.rest, line, i, false)] as const,
    ),
  ];
  return found.flatMap(([{ expression, weight, verb, rest }, parts]) => {
    if (parts === undefined || parts.length === 0) return [];
    const start = parts[0] as number;
    const end = (parts.at(-1) as number) + 1;
    if (line.tokens.slice(start + 1, end).some((t) => t.afterPunctuation === true)) return [];
    const { canonical, level, kind: category } = expression;
    return [
      {
        start,
        end,
        canonical,
        category,
        level,
        parts,
        weight,
        size: rest.length,
        isFixed: verb === undefined,
      },
    ];
  });
}

/** Non-overlapping expressions of a line, longest first on overlap, returned in line order. */
export function findMwesEs(
  index: MweIndexEs,
  tokens: readonly Token[],
  lemmas: readonly string[],
  table: FormTable,
): Mwe[] {
  const line = { tokens, lemmas, table };
  const ranked = tokens
    .flatMap((_, i) => candidatesAt(index, line, i))
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        b.end - b.start - (a.end - a.start) ||
        b.size - a.size ||
        Number(b.isFixed) - Number(a.isFixed) ||
        a.start - b.start,
    );
  const taken: Mwe[] = [];
  for (const { weight: _weight, size: _size, isFixed: _isFixed, ...mwe } of ranked) {
    if (taken.every((t) => mwe.end <= t.start || mwe.start >= t.end)) taken.push(mwe);
  }
  return taken.sort((a, b) => a.start - b.start);
}

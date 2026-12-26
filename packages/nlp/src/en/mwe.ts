// English multi-word expression finder: lemma patterns with separable particles and slots.
// No parser, so separable phrasal verbs rely on heuristics (see `gapEnd` and `acceptGap`).
import type { Mwe, MweCategory } from "../pack";
import type { Token } from "../token";
import { COLLOCATIONS, IDIOMS, PHRASAL_VERBS } from "./mwe-list";

type Element =
  | { kind: "word"; word: string; lemma: string }
  | { kind: "det" | "possessive" | "reflexive" | "any" | "gap" };

interface Pattern {
  canonical: string;
  category: MweCategory;
  elements: Element[];
  /** Words the pattern needs; longer expressions win overlaps. */
  weight: number;
}

/** Most words an object can take between a verb and its particle ("turn the kitchen lights off"). */
const MAX_GAP = 3;
const DETERMINERS = new Set(
  "a an the this that these those my your his her its our their some any no another every".split(
    " ",
  ),
);
const POSSESSIVES = new Set("my your his her its our their one's".split(" "));
const REFLEXIVES = new Set(
  "myself yourself himself herself itself ourselves yourselves themselves oneself".split(" "),
);
/** Words that end an object: a particle, preposition or conjunction starts something else. */
const GAP_STOPPERS = new Set(
  `up down in out on off over away back around round through along about across by forward
  apart together after into with for to of at from and or but because when if so then than
  as while`.split(/\s+/),
);
/** Determiners that make the word after a particle its object: "on the table" is a place. */
const ARTICLES_AND_POSSESSIVES = new Set("a an the my your his her our their".split(" "));
/** "it's", "he's": contractions of "is"/"has", not possessives. */
const IS_CONTRACTIONS = new Set(
  "it's he's she's that's what's there's here's who's where's how's let's".split(" "),
);
/** "Let's go" is "let us", a suggestion: its lemma is "let", but it is no "let go" or "let out". */
const LET_US = "let's";
const SLOTS: ReadonlyMap<string, Element["kind"]> = new Map([
  ["one's", "possessive"],
  ["someone's", "possessive"],
  ["oneself", "reflexive"],
  ["someone", "any"],
  ["+", "gap"],
]);

function toElement(word: string, category: MweCategory, lemma: (w: string) => string): Element {
  const slot = SLOTS.get(word);
  if (slot !== undefined) return { kind: slot } as Element;
  if (category === "collocation" && /^(?:a|an|the)$/.test(word)) return { kind: "det" };
  return { kind: "word", word, lemma: lemma(word) };
}

function compile(line: string, category: MweCategory, lemma: (w: string) => string): Pattern {
  const words = line.replace("+", " + ").trim().split(/\s+/);
  const elements = words.map((w) => toElement(w, category, lemma));
  if (elements[0]?.kind !== "word") throw new Error(`MWE must start with a word: ${line}`);
  const weight = elements.filter((e) => e.kind !== "gap" && e.kind !== "det").length;
  return { canonical: line.replace("+", " "), category, elements, weight };
}

function entries(list: string): string[] {
  return list
    .split(/\||\n/)
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** Patterns indexed by the lemma and the spelling of their first word. */
export type MweIndex = ReadonlyMap<string, readonly Pattern[]>;

export function buildMweIndex(lemma: (word: string) => string): MweIndex {
  const index = new Map<string, Pattern[]>();
  const lists: [string, MweCategory][] = [
    [PHRASAL_VERBS, "phrasal-verb"],
    [IDIOMS, "idiom"],
    [COLLOCATIONS, "collocation"],
  ];
  for (const [list, category] of lists) {
    for (const line of entries(list)) {
      const pattern = compile(line, category, lemma);
      const first = pattern.elements[0];
      if (first?.kind !== "word") continue;
      for (const key of new Set([first.lemma, first.word])) {
        index.set(key, [...(index.get(key) ?? []), pattern]);
      }
    }
  }
  return index;
}

interface Line {
  tokens: readonly Token[];
  lemmas: readonly string[];
}

function isPossessive(normal: string): boolean {
  if (IS_CONTRACTIONS.has(normal)) return false;
  return POSSESSIVES.has(normal) || /.'s$/.test(normal);
}

/** Token positions after `el` matches at `i`; several when the element may take 0–n tokens. */
function stepsFor(el: Element, line: Line, i: number): number[] {
  const normal = line.tokens[i]?.normal;
  if (el.kind === "gap") return gapEnds(line, i);
  if (el.kind === "det") return normal !== undefined && DETERMINERS.has(normal) ? [i + 1, i] : [i];
  if (normal === undefined) return [];
  if (el.kind === "word") return line.lemmas[i] === el.lemma || normal === el.word ? [i + 1] : [];
  if (el.kind === "possessive") return isPossessive(normal) ? [i + 1] : [];
  if (el.kind === "reflexive") return REFLEXIVES.has(normal) ? [i + 1] : [];
  return [i + 1];
}

/**
 * An object between verb and particle: up to MAX_GAP words, none a stopper. "that" only stops
 * after the first word ("turn that off" vs "pick them up that day").
 */
function gapEnds(line: Line, start: number): number[] {
  const ends = [start];
  for (let i = start; i < line.tokens.length && i - start < MAX_GAP; i++) {
    const normal = line.tokens[i]?.normal ?? "";
    if (GAP_STOPPERS.has(normal) || (normal === "that" && i > start)) break;
    ends.push(i + 1);
  }
  return ends;
}

/** "Put it on the table": a particle followed by an article is a preposition, not a phrasal verb. */
function acceptGap(line: Line, end: number): boolean {
  return !ARTICLES_AND_POSSESSIVES.has(line.tokens[end]?.normal ?? "");
}

/** Only idioms may span punctuation ("so far, so good"); "Look, up there" is no phrasal verb. */
function crossesPunctuation(line: Line, start: number, end: number): boolean {
  return line.tokens.slice(start + 1, end).some((t) => t.afterPunctuation === true);
}

/** End of the shortest match of `elements` from token `i`, or undefined. */
function matchFrom(
  elements: readonly Element[],
  line: Line,
  i: number,
  gapped: boolean,
): number | undefined {
  const [el, ...rest] = elements;
  if (el === undefined) return gapped && !acceptGap(line, i) ? undefined : i;
  for (const next of stepsFor(el, line, i)) {
    const end = matchFrom(rest, line, next, gapped || (el.kind === "gap" && next > i));
    if (end !== undefined) return end;
  }
  return undefined;
}

function candidates(index: MweIndex, line: Line): (Mwe & { weight: number })[] {
  const found: (Mwe & { weight: number })[] = [];
  line.tokens.forEach((token, start) => {
    if (token.normal === LET_US) return;
    const keys = new Set([line.lemmas[start] ?? "", token.normal]);
    const patterns = new Set([...keys].flatMap((k) => index.get(k) ?? []));
    for (const p of patterns) {
      const end = matchFrom(p.elements, line, start, false);
      if (end === undefined) continue;
      if (p.category !== "idiom" && crossesPunctuation(line, start, end)) continue;
      found.push({ start, end, canonical: p.canonical, category: p.category, weight: p.weight });
    }
  });
  return found;
}

/** Non-overlapping expressions in a line, longest first on overlap, returned in line order. */
export function findMwesEn(
  index: MweIndex,
  tokens: readonly Token[],
  lemmas: readonly string[],
): Mwe[] {
  const ranked = candidates(index, { tokens, lemmas }).sort(
    (a, b) => b.weight - a.weight || a.start - b.start || a.end - b.end,
  );
  const taken: Mwe[] = [];
  for (const { weight: _weight, ...mwe } of ranked) {
    if (taken.every((t) => mwe.end <= t.start || mwe.start >= t.end)) taken.push(mwe);
  }
  return taken.sort((a, b) => a.start - b.start);
}

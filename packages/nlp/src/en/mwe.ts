// English multi-word expression finder: lemma patterns with separable particles and slots.
// No parser, so separable phrasal verbs rely on heuristics (see `gapEnd` and `acceptGap`).
import type { Mwe } from "../pack";
import type { Token } from "../token";
import { type Element, type MweIndex, patternsFor } from "./mwe-patterns";

export { buildMweIndex, type MweIndex } from "./mwe-patterns";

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
/** Words that end an object: a particle, preposition, conjunction, subject or verb starts something else. */
const GAP_STOPPERS = new Set(
  `up down in out on off over away back around round through along about across by forward
  apart together after into with for to of at from and or but because when if so then than
  as while i he she we they i'm come go going get is are was were should will right left`.split(
    /\s+/,
  ),
);
/** "I see you're off": another sentence has begun. */
const SUBJECT_AND_VERB = /'(?:re|ve|ll|m|d)$/;
/** Determiners that make the word after a particle its object: "on the table" is a place. */
const ARTICLES_AND_POSSESSIVES = new Set("a an the my your his her our their".split(" "));
/** "it's", "he's": contractions of "is"/"has", not possessives. */
const IS_CONTRACTIONS = new Set(
  "it's he's she's that's what's there's here's who's where's how's let's".split(" "),
);
/** "Let's go" is "let us", a suggestion: its lemma is "let", but it is no "let go" or "let out". */
const LET_US = "let's";

interface Line {
  tokens: readonly Token[];
  lemmas: readonly string[];
}

function isPossessive(normal: string): boolean {
  if (IS_CONTRACTIONS.has(normal)) return false;
  return POSSESSIVES.has(normal) || /.'s$/.test(normal);
}

/** A clitic alone ("'d") is the end of a word ("you'd"). */
function isSpelled(normal: string, word: string): boolean {
  return word.startsWith("'") ? normal.endsWith(word) : normal === word;
}

/** Token positions after `el` matches at `i`; several when the element may take 0–n tokens. */
function stepsFor(el: Element, line: Line, i: number): number[] {
  const normal = line.tokens[i]?.normal;
  if (el.kind === "gap") return gapEnds(line, i);
  if (el.kind === "det") return normal !== undefined && DETERMINERS.has(normal) ? [i + 1, i] : [i];
  if (el.kind === "pause") {
    return normal === undefined || line.tokens[i]?.afterPunctuation === true ? [i] : [];
  }
  if (normal === undefined) return [];
  if (el.kind === "word") return line.lemmas[i] === el.lemma || normal === el.word ? [i + 1] : [];
  if (el.kind === "exact") return isSpelled(normal, el.word) ? [i + 1] : [];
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
    if (
      GAP_STOPPERS.has(normal) ||
      SUBJECT_AND_VERB.test(normal) ||
      (normal === "that" && i > start)
    )
      break;
    ends.push(i + 1);
  }
  return ends;
}

/**
 * "Put it on the table": a particle followed by an article is a preposition, not a phrasal verb.
 * "In" nearly always is one ("it takes a year in Paris"), unless the phrase ends there.
 */
function acceptGap(line: Line, end: number): boolean {
  const next = line.tokens[end];
  if (next === undefined || next.afterPunctuation === true) return true;
  return line.tokens[end - 1]?.normal !== "in" && !ARTICLES_AND_POSSESSIVES.has(next.normal);
}

/** Only idioms may span punctuation ("so far, so good"); "Look, up there" is no phrasal verb. */
function crossesPunctuation(line: Line, start: number, end: number): boolean {
  return line.tokens.slice(start + 1, end).some((t) => t.afterPunctuation === true);
}

/** The tokens of an expression, without the object in the middle, and where it ends. */
interface Match {
  end: number;
  parts: readonly number[];
}

/** Shortest match of `elements` from token `i`, or undefined. */
function matchFrom(
  elements: readonly Element[],
  line: Line,
  i: number,
  gapped: boolean,
): Match | undefined {
  const [el, ...rest] = elements;
  if (el === undefined) return gapped && !acceptGap(line, i) ? undefined : { end: i, parts: [] };
  const isGap = el.kind === "gap";
  for (const next of stepsFor(el, line, i)) {
    const tail = matchFrom(rest, line, next, gapped || (isGap && next > i));
    if (tail === undefined) continue;
    return { end: tail.end, parts: next > i && !isGap ? [i, ...tail.parts] : tail.parts };
  }
  return undefined;
}

/** "It is used to open doors" is no "used to"; "I'm used to it" starts at its "be". */
const isPassiveUse = ({ tokens, lemmas }: Line, at: number) =>
  tokens[at]?.normal === "used" && lemmas[at - 1] === "be";

type Candidate = Mwe & { weight: number };

function candidates(index: MweIndex, line: Line): Candidate[] {
  const found: Candidate[] = [];
  line.tokens.forEach((token, start) => {
    if (token.normal === LET_US) return;
    if (isPassiveUse(line, start)) return;
    for (const p of patternsFor(index, token.normal, line.lemmas[start] ?? "")) {
      const match = matchFrom(p.elements, line, start, false);
      if (match === undefined) continue;
      const { end, parts } = match;
      if (p.category !== "idiom" && crossesPunctuation(line, start, end)) continue;
      const level = p.level === undefined ? {} : { level: p.level };
      const { canonical, category, weight } = p;
      found.push({ start, end, parts, canonical, category, ...level, weight });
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

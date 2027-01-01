// Turns the expression lists into patterns to search (syntax: see mwe-list.ts).
import type { CefrLevel } from "../frequency";
import type { MweCategory } from "../pack";
import { IDIOMS } from "./idiom-list";
import { COLLOCATIONS, type ExpressionsByLevel, STRUCTURES } from "./mwe-list";
import { PHRASAL_VERBS } from "./phrasal-verb-list";

export type Element =
  | { kind: "word"; word: string; lemma: string }
  | { kind: "exact"; word: string }
  | { kind: "det" | "possessive" | "reflexive" | "any" | "gap" | "pause" };

export interface Pattern {
  canonical: string;
  category: MweCategory;
  level: CefrLevel | undefined;
  elements: readonly Element[];
  /** Words the pattern needs; longer expressions win overlaps. */
  weight: number;
}

/** Patterns indexed by the lemma and the spelling of their first word. */
export type MweIndex = ReadonlyMap<string, readonly Pattern[]>;

const SLOTS: ReadonlyMap<string, Element> = new Map([
  ["one's", { kind: "possessive" }],
  ["someone's", { kind: "possessive" }],
  ["oneself", { kind: "reflexive" }],
  ["someone", { kind: "any" }],
  ["+", { kind: "gap" }],
  ["$", { kind: "pause" }],
]);
const WEIGHTLESS: ReadonlySet<Element["kind"]> = new Set(["gap", "det", "pause"]);

function toElement(word: string, category: MweCategory, lemma: (w: string) => string): Element {
  const slot = SLOTS.get(word);
  if (slot !== undefined) return slot;
  if (category === "collocation" && /^(?:a|an|the)$/.test(word)) return { kind: "det" };
  const normal = word.toLowerCase();
  if (normal.startsWith("=")) return { kind: "exact", word: normal.slice(1) };
  if (normal.includes("'")) return { kind: "exact", word: normal };
  return { kind: "word", word: normal, lemma: lemma(normal) };
}

/** The dictionary form of a list entry: "(be) =bound to" → "be bound to". */
function nameOf(entry: string): string {
  const named = entry.split(">")[1] ?? entry;
  return named.replaceAll("+", " ").replace(/[()=$]/g, "");
}

function compile(
  entry: string,
  category: MweCategory,
  level: CefrLevel | undefined,
  lemma: (w: string) => string,
): Pattern {
  const searched = (entry.split(">")[0] ?? entry).replace(/^\([^)]*\)/, "");
  const words = searched.replaceAll("+", " + ").replaceAll("$", " $").trim().split(/\s+/);
  const elements = words.map((w) => toElement(w, category, lemma));
  const first = elements[0]?.kind;
  if (first !== "word" && first !== "exact") {
    throw new Error(`MWE must start with a word: ${entry}`);
  }
  const weight = elements.filter((e) => !WEIGHTLESS.has(e.kind)).length;
  return { canonical: nameOf(entry), category, level, elements, weight };
}

function entries(list: string): string[] {
  return list
    .split(/\||\n/)
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

function byLevel(lists: ExpressionsByLevel, category: MweCategory) {
  return Object.entries(lists).map(([level, list]) => ({
    list,
    category,
    level: level as CefrLevel,
  }));
}

const LISTS: readonly { list: string; category: MweCategory; level: CefrLevel | undefined }[] = [
  ...byLevel(PHRASAL_VERBS, "phrasal-verb"),
  ...byLevel(IDIOMS, "idiom"),
  ...byLevel(STRUCTURES, "structure"),
  { list: COLLOCATIONS, category: "collocation", level: undefined },
];

function firstKeys(pattern: Pattern): Set<string> {
  const first = pattern.elements[0];
  if (first?.kind === "word") return new Set([first.lemma, first.word]);
  return new Set(first?.kind === "exact" ? [first.word] : []);
}

export function buildMweIndex(lemma: (word: string) => string): MweIndex {
  const index = new Map<string, Pattern[]>();
  for (const { list, category, level } of LISTS) {
    for (const entry of entries(list)) {
      const pattern = compile(entry, category, level, lemma);
      for (const key of firstKeys(pattern)) {
        const patterns = index.get(key);
        if (patterns) patterns.push(pattern);
        else index.set(key, [pattern]);
      }
    }
  }
  return index;
}

/** Patterns that may start at a word; "you'd" also starts those of "'d". */
export function patternsFor(index: MweIndex, normal: string, lemma: string): Set<Pattern> {
  const clitic = normal.lastIndexOf("'");
  const keys = new Set([lemma, normal, ...(clitic > 0 ? [normal.slice(clitic)] : [])]);
  return new Set([...keys].flatMap((key) => index.get(key) ?? []));
}

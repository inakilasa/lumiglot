// What the app needs from a language: words, lemmas, expressions, frequency and categories.
import type { CefrLevel } from "./frequency";
import type { Token } from "./token";

/** Things a learner can choose to prioritise (roadmap M4-T3). */
export const PRIORITY_CATEGORIES = [
  "phrasal-verb",
  "irregular-verb",
  "idiom",
  "slang",
  "false-friend",
  "tense-pattern",
] as const;

export type PriorityCategory = (typeof PRIORITY_CATEGORIES)[number];

/** Kinds of multi-word expression. Structures ("had better") and collocations are no priority category. */
export type MweCategory = "phrasal-verb" | "idiom" | "structure" | "collocation";

/** A multi-word expression found in a token list ("turn it off" → "turn off"). */
export interface Mwe {
  /** Index of the first token. */
  start: number;
  /** Index after the last token (exclusive). */
  end: number;
  /** Its own tokens, in order: "turn" and "off" in "turn the lights off", not the object. */
  parts: readonly number[];
  /** Level it is usually learnt at. Without one it is understood word by word: not proposed. */
  level?: CefrLevel;
  /** Dictionary form ("turn off"). */
  canonical: string;
  category: MweCategory;
}

/** Something in a line that matches a priority category. */
export interface PrioritySpan {
  /** Index of the first token. */
  start: number;
  /** Index after the last token (exclusive). */
  end: number;
  category: PriorityCategory;
  /** Short explanation: dictionary form, tense name or meaning of a false friend. */
  note?: string;
}

const CATEGORY_SET: ReadonlySet<string> = new Set(PRIORITY_CATEGORIES);

/** Stored in `priorities` when the learner switched every category off on purpose. */
export const NO_PRIORITIES = "none";

/**
 * Categories a profile has switched on. `priorities` is stored as free strings, so unknown
 * entries (from a newer app version or a hand-edited backup) are ignored. A profile that never
 * chose anything (empty list, the default) has every category on.
 */
export function enabledCategories(priorities: readonly string[]): PriorityCategory[] {
  const chosen = PRIORITY_CATEGORIES.filter((c) => priorities.includes(c));
  if (chosen.length > 0) return chosen;
  return priorities.includes(NO_PRIORITIES) ? [] : [...PRIORITY_CATEGORIES];
}

/**
 * Note: the first toggle writes every category explicitly, so a category added in a later
 * version stays off for that learner until they switch it on.
 * Returns the profile's priorities with one category switched on or off; other entries stay. */
export function togglePriority(
  priorities: readonly string[],
  category: PriorityCategory,
  on: boolean,
): string[] {
  // Start from the effective set so toggling in a default profile doesn't switch the others off.
  const current = new Set<string>(enabledCategories(priorities));
  if (on) current.add(category);
  else current.delete(category);
  const unknown = priorities.filter((p) => !CATEGORY_SET.has(p) && p !== NO_PRIORITIES);
  const known = PRIORITY_CATEGORIES.filter((c) => current.has(c));
  return [...unknown, ...(known.length > 0 ? known : [NO_PRIORITIES])];
}

/** Spans whose category is in `enabled`. */
export function keepEnabled(
  spans: readonly PrioritySpan[],
  enabled: readonly string[],
): PrioritySpan[] {
  const on = new Set(enabled.filter((c) => CATEGORY_SET.has(c)));
  return spans.filter((s) => on.has(s.category));
}

export interface LanguagePack {
  /** ISO 639-1 code ("en"). */
  iso: string;
  tokenize(text: string): Token[];
  lemma(token: Token): string;
  /** Dictionary terms of a tapped word in its line, best first; without it, only its lemma. */
  readings?(tokens: readonly Token[], index: number): string[];
  findMwes(tokens: readonly Token[]): Mwe[];
  /** Priority-category items in a line; `nativeLang` selects the false-friend list. */
  findPriorities(tokens: readonly Token[], nativeLang: string): PrioritySpan[];
  /** Best frequency rank among the lemma's forms (1 = most frequent); undefined if unlisted. */
  frequencyRank(lemma: string): number | undefined;
  /**
   * Level a word is learnt at when its frequency misleads who reads our meanings (Spanish, or English
   * for the Spanish pack): "A1" for a word that reads the same, higher for a common one that means something else.
   */
  ownLevel?(lemma: string): CefrLevel | undefined;
  /** Categories this pack offers for prioritising, in display order. */
  categories: readonly PriorityCategory[];
}

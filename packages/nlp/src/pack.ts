// What the app needs from a language: words, lemmas, expressions, frequency and categories.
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

/** Kinds of multi-word expression. Collocations are not a priority category of their own. */
export type MweCategory = "phrasal-verb" | "idiom" | "collocation";

/** A multi-word expression found in a token list ("turn it off" → "turn off"). */
export interface Mwe {
  /** Index of the first token. */
  start: number;
  /** Index after the last token (exclusive). */
  end: number;
  /** Dictionary form ("turn off"). */
  canonical: string;
  category: MweCategory;
}

export interface LanguagePack {
  /** ISO 639-1 code ("en"). */
  iso: string;
  tokenize(text: string): Token[];
  lemma(token: Token): string;
  findMwes(tokens: readonly Token[]): Mwe[];
  /** Best frequency rank among the lemma's forms (1 = most frequent); undefined if unlisted. */
  frequencyRank(lemma: string): number | undefined;
  /** Categories this pack offers for prioritising, in display order. */
  categories: readonly PriorityCategory[];
}

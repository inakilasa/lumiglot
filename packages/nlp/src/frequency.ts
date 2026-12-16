// Interim level hint (M3-T4): a learner at a CEFR level knows words up to a frequency rank.
import type { Profile } from "@lumiglot/core";

export type CefrLevel = Profile["cefr"];

/** Word → rank (1 = most frequent). */
export type FrequencyList = ReadonlyMap<string, number>;

/**
 * "Known up to rank" per level, on a list of word forms (applied to lemma ranks since M4-T1c, so it highlights slightly fewer words) from film subtitles. Heuristic: learner
 * vocabulary sizes (Milton & Alexiou 2020) scaled up for word forms; see data/en/SOURCE.md.
 */
export const CEFR_RANK_CUTOFF: Readonly<Record<CefrLevel, number>> = {
  A1: 800,
  A2: 1_800,
  B1: 3_500,
  B2: 6_000,
  C1: 10_000,
  C2: 20_000,
};

const MAX_ENTRIES = 100_000;
const MAX_WORD_LENGTH = 64;

/** One word per line, most frequent first. Blank, overlong and repeated lines are skipped. */
export function parseFrequencyList(text: string): FrequencyList {
  const ranks = new Map<string, number>();
  for (const line of text.split("\n")) {
    const word = line.trim().toLowerCase();
    if (word === "" || word.length > MAX_WORD_LENGTH || ranks.has(word)) continue;
    ranks.set(word, ranks.size + 1);
    if (ranks.size === MAX_ENTRIES) break;
  }
  return ranks;
}

// The source list splits contractions at the apostrophe ("don't" → "don" + "t").
const CLITIC = /^(.+)'(?:s|t|ll|d|re|ve|m)$/;

/** Rank of a word as written in a subtitle; "don't", "rabbit's" are looked up by their stem. */
export function wordRank(word: string, list: FrequencyList): number | undefined {
  const normal = word.toLowerCase().replaceAll("’", "'");
  const stem = CLITIC.exec(normal)?.[1];
  return list.get(normal) ?? (stem === undefined ? undefined : list.get(stem));
}

const HAS_LETTER = /\p{L}/u;
const CAPITALISED = /^\p{Lu}/u;

/**
 * Whether to highlight a word for a learner at `level`: rarer than the level's cutoff, or not
 * in the list at all. Capitalised words are skipped: in films they are mostly names ("Neo"),
 * which the list also contains; the rare capitalised first word of a line is the price.
 */
export function isAboveLevel(word: string, list: FrequencyList, level: CefrLevel): boolean {
  if (!HAS_LETTER.test(word) || CAPITALISED.test(word)) return false;
  const rank = wordRank(word, list);
  return rank === undefined || rank > CEFR_RANK_CUTOFF[level];
}

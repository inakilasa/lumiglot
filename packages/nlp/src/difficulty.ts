// Difficulty of a subtitle track for one learner (M4-T8): unknown-word ratio, speech speed and
// slang density, combined into a label shown where a track is played.

import type { Cue } from "@lumiglot/core";
import type { LanguagePack } from "./pack";
import { glossLangOf } from "./subtitle-modes";

export const DIFFICULTY_LABELS = ["easy", "medium", "hard", "veryHard"] as const;
export type DifficultyLabel = (typeof DIFFICULTY_LABELS)[number];

export interface TrackDifficulty {
  /** Words in the track (tokens with a letter). */
  words: number;
  /** Share of words the learner probably does not know, 0..1. */
  unknownRatio: number;
  /** Words per minute between the first cue start and the last cue end. */
  wordsPerMinute: number;
  /** Share of words that belong to a slang expression, 0..1. */
  slangDensity: number;
  label: DifficultyLabel;
}

/** Unknown-word ratio at or above these values is medium / hard / very hard. */
export const UNKNOWN_RATIO_BANDS = [0.05, 0.1, 0.18] as const;
/** Fast speech or heavy slang moves the label one step up. */
export const FAST_WORDS_PER_MINUTE = 170;
export const HEAVY_SLANG_DENSITY = 0.03;
/** Below this many words the numbers are noise: no label is given. */
export const MIN_WORDS = 30;

const HAS_LETTER = /\p{L}/u;

function labelFor(ratio: number, wpm: number, slang: number): DifficultyLabel {
  let step = UNKNOWN_RATIO_BANDS.filter((band) => ratio >= band).length;
  if (wpm >= FAST_WORDS_PER_MINUTE || slang >= HEAVY_SLANG_DENSITY) step += 1;
  return DIFFICULTY_LABELS[Math.min(step, DIFFICULTY_LABELS.length - 1)] ?? "veryHard"; // fallback only for noUncheckedIndexedAccess
}

/**
 * Difficulty of `cues` for a learner. `isUnknown` is the same test the player uses to highlight
 * a word (one word in, true when probably unknown). Returns undefined for a track too short to
 * judge. Pure.
 */
export function trackDifficulty(
  cues: readonly Cue[],
  pack: LanguagePack,
  isUnknown: (word: string) => boolean,
): TrackDifficulty | undefined {
  let words = 0;
  let unknown = 0;
  let slangWords = 0;
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const cue of cues) {
    first = Math.min(first, cue.startMs);
    last = Math.max(last, cue.endMs);
    const tokens = pack.tokenize(cue.text).filter((t) => HAS_LETTER.test(t.normal));
    words += tokens.length;
    for (const token of tokens) if (isUnknown(token.text)) unknown += 1;
    // The native language only selects false friends; slang spans do not depend on it.
    for (const span of pack.findPriorities(tokens, glossLangOf(pack.iso))) {
      if (span.category === "slang") slangWords += span.end - span.start;
    }
  }
  const minutes = (last - first) / 60_000;
  if (words < MIN_WORDS || !(minutes > 0)) return undefined;
  const unknownRatio = unknown / words;
  const wordsPerMinute = words / minutes;
  const slangDensity = slangWords / words;
  return {
    words,
    unknownRatio,
    wordsPerMinute,
    slangDensity,
    label: labelFor(unknownRatio, wordsPerMinute, slangDensity),
  };
}

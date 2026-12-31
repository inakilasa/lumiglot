// The short quiz after a film: the line with the saved word missing and up to four words to choose from.
import type { Cue, SavedItem } from "@lumiglot/core";
import { segmentLine } from "@lumiglot/nlp";
import { clozeSentence } from "../review/store";

export const QUIZ_SIZE = 10;
const OPTIONS = 4;
const MIN_FILLER_LETTERS = 4;

export interface QuizQuestion {
  item: SavedItem;
  /** The line with the word hidden. */
  line: string;
  /** The right text and the wrong ones, shuffled. */
  options: readonly string[];
}

type Random = () => number;

function shuffle<T>(values: readonly T[], random: Random): T[] {
  return values
    .map((value) => ({ value, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ value }) => value);
}

/** Other words of the film, to fill in when few were saved. Names (capitalised) are left out. */
export function fillerWords(cues: readonly Cue[], lang: string): string[] {
  const words = cues.flatMap((cue) =>
    segmentLine(cue.text, lang).flatMap((s) =>
      s.isWord && s.text.length >= MIN_FILLER_LETTERS && s.text === s.text.toLowerCase()
        ? [s.text]
        : [],
    ),
  );
  return [...new Set(words)];
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function optionsFor(item: SavedItem, pools: readonly (readonly string[])[], random: Random) {
  const line = item.sentence.toLowerCase();
  const options = [item.text];
  for (const pool of pools) {
    for (const text of shuffle(pool, random)) {
      if (options.length >= OPTIONS) break;
      // A word already in the line would give itself away.
      if (options.some((o) => same(o, text)) || line.includes(text.toLowerCase())) continue;
      options.push(text);
    }
  }
  return shuffle(options, random);
}

/**
 * Up to `QUIZ_SIZE` questions, in random order. An item whose text is not in its line (nothing to
 * hide), a repeated text, or one with no wrong option is left out. Pure: chance comes from `random`.
 */
export function buildQuiz(
  items: readonly SavedItem[],
  filler: readonly string[],
  random: Random = Math.random,
): QuizQuestion[] {
  const saved = items.map((item) => item.text);
  const seen = new Set<string>();
  const questions = shuffle(items, random).flatMap((item): QuizQuestion[] => {
    const line = clozeSentence(item);
    const key = item.text.toLowerCase();
    if (line === item.sentence || seen.has(key)) return [];
    const options = optionsFor(item, [saved, filler], random);
    if (options.length < 2) return [];
    seen.add(key);
    return [{ item, line, options }];
  });
  return questions.slice(0, QUIZ_SIZE);
}

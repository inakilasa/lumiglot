// "Words understood": which words of a line the on-device speech model wrote back when the
// learner said it. A text comparison only, never a pronunciation or accent score: the model
// makes its own mistakes, so the UI words it as a hint.
import { segmentLine } from "../segment";
import { type SpokenToken, spokenTokens, tokensOfWord } from "./spoken-tokens";

export type SpokenWordStatus = "heard" | "missed" | "unchecked";

/** A piece of the line as written; words carry a status, spaces and punctuation do not. */
export interface ComparedPart {
  readonly text: string;
  readonly status?: SpokenWordStatus;
}

export interface LineComparison {
  readonly parts: readonly ComparedPart[];
  /** Words of the line the model wrote back. */
  readonly heard: number;
  /** Words judged (numbers the model may have written another way are left out). */
  readonly total: number;
}

/** Bounds the work on untrusted text (a line or a transcript): ~100 words each. */
export const MAX_COMPARED_CHARS = 600;

/** At most one letter added, dropped or changed; only for words of 5+ letters. */
function oneEditApart(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function sameWord(a: SpokenToken, b: SpokenToken): boolean {
  return a.spellings.some((x) => b.spellings.some((y) => x === y || oneEditApart(x, y)));
}

/** Longest common subsequence in order: which line tokens were matched by heard ones. */
function matchedTokens(line: SpokenToken[], heard: SpokenToken[]): boolean[] {
  const cols = heard.length + 1;
  const table = new Uint16Array((line.length + 1) * cols);
  for (let i = line.length - 1; i >= 0; i -= 1) {
    for (let j = heard.length - 1; j >= 0; j -= 1) {
      const here = i * cols + j;
      table[here] = sameWord(line[i] as SpokenToken, heard[j] as SpokenToken)
        ? (table[here + cols + 1] ?? 0) + 1
        : Math.max(table[here + cols] ?? 0, table[here + 1] ?? 0);
    }
  }
  const matched = line.map(() => false);
  let i = 0;
  let j = 0;
  while (i < line.length && j < heard.length) {
    const here = i * cols + j;
    // Taking a match is always optimal in an LCS.
    if (sameWord(line[i] as SpokenToken, heard[j] as SpokenToken)) {
      matched[i] = true;
      i += 1;
      j += 1;
      continue;
    }
    if ((table[here + cols] ?? 0) >= (table[here + 1] ?? 0)) i += 1;
    else j += 1;
  }
  return matched;
}

/**
 * Compares the line with what the model wrote. Case, accents, punctuation, apostrophes,
 * English contractions ("don't" = "do not") and numbers 0–10 written as digits or words do not
 * count; one typo is forgiven in long words. A missed word with a digit is "unchecked".
 */
export function compareSpokenLine(line: string, heardText: string, lang: string): LineComparison {
  // Whole segments only: a word is never cut in two at the limit.
  const segments = segmentLine(line.slice(0, MAX_COMPARED_CHARS + 50), lang).filter(
    (s) => s.index + s.text.length <= MAX_COMPARED_CHARS,
  );
  const words = segments.map((s) => (s.isWord ? tokensOfWord(s.text, lang) : []));
  const flat = words.flat();
  const matched = matchedTokens(flat, spokenTokens(heardText.slice(0, MAX_COMPARED_CHARS), lang));
  let next = 0;
  let heard = 0;
  let total = 0;
  const parts = segments.map((segment, index): ComparedPart => {
    const tokens = words[index] ?? [];
    if (!segment.isWord || tokens.length === 0) return { text: segment.text };
    const ok = tokens.every((_, k) => matched[next + k]);
    next += tokens.length;
    const status = ok ? "heard" : tokens.some((t) => t.numeric) ? "unchecked" : "missed";
    if (status !== "unchecked") total += 1;
    if (status === "heard") heard += 1;
    return { text: segment.text, status };
  });
  const shown = parts.reduce((sum, part) => sum + part.text.length, 0);
  const rest = line.slice(shown); // past the limit: shown as written, not judged
  return { parts: rest ? [...parts, { text: rest }] : parts, heard, total };
}

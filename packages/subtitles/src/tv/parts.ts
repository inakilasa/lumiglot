import type { Part } from "./draft";
import {
  LINE_CHARS,
  MAX_LINES,
  MAX_LINES_WORDS_ONLY,
  splitPieces,
  wrapText,
  wrapUnits,
} from "./layout";
import { sanitizeLine } from "./sanitize";

/** A hard word (or expression) and its meaning, from the offline dictionary. */
export interface TvGloss {
  surface: string;
  gloss: string;
}

/** Hard words shown with one cue, so a hint never fills the screen. */
export const MAX_WORDS_PER_CUE = 4;
/** Meanings kept per word when a cue has several words. */
const MEANINGS_WHEN_CROWDED = 2;
const MAX_PIECES = 24;

const wrapAll = (lines: readonly string[]) => lines.flatMap((line) => wrapText(line));
const weightOf = (text: string) => text.length + 1;

/** Keeps a translation within `budget` lines, ending with an ellipsis when it had to be cut. */
function limitLines(lines: string[], budget: number): string[] {
  if (lines.length <= budget) return lines;
  const kept = lines.slice(0, budget);
  const last = kept.at(-1) ?? "";
  kept[kept.length - 1] = `${last.slice(0, LINE_CHARS - 1).trimEnd()}…`;
  return kept;
}

interface Pair {
  original: string[];
  native: string[];
  weight: number;
}

const toPart = ({ original, native, weight }: Pair): Part => ({
  lines: [...original, ...limitLines(native, Math.max(1, MAX_LINES - original.length))],
  weight,
});

/** Original with its translation: one part if it fits, else both cut in the same number of pieces. */
export function dualParts(original: readonly string[], native: readonly string[]): Part[] {
  const originalLines = wrapAll(original);
  const whole = [...originalLines, ...wrapAll(native)];
  const originalText = original.join(" ");
  if (whole.length <= MAX_LINES) return [{ lines: whole, weight: weightOf(originalText) }];
  const nativeText = native.join(" ");
  let pairs: Pair[] = [];
  for (let count = 2; count <= MAX_PIECES; count++) {
    const o = splitPieces(originalText, count);
    const n = nativeText === "" ? [] : splitPieces(nativeText, count);
    // A translation piece never gets a part of its own: surplus ones join the last original piece.
    const joined =
      n.length > o.length ? [...n.slice(0, o.length - 1), n.slice(o.length - 1).join(" ")] : n;
    pairs = o.map((piece, i) => ({
      original: wrapText(piece),
      native: wrapText(joined[i] ?? ""),
      weight: weightOf(piece),
    }));
    if (pairs.every((p) => p.original.length + p.native.length <= MAX_LINES) || o.length < count)
      break;
  }
  // Only a translation that cannot fit even then (a one-word line with a long translation) is cut.
  return pairs.map(toPart);
}

const plainWords = (text: string) =>
  ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim()} `;

/** Index of the piece where `surface` starts (whole words, even across a cut), or -1. */
function pieceHolding(pieces: readonly string[][], surface: string): number {
  const texts = pieces.map((piece) => plainWords(piece.join(" ")).trim());
  const full = ` ${texts.join(" ")} `;
  const at = full.indexOf(plainWords(surface));
  if (at < 0) return -1;
  let end = 0;
  for (const [i, text] of texts.entries()) {
    end += text.length + 1;
    if (at < end) return i;
  }
  return -1;
}

function hintUnits(items: readonly TvGloss[]): string[] {
  const keep = items.length > 1 ? MEANINGS_WHEN_CROWDED : Number.POSITIVE_INFINITY;
  return items.map((item) => {
    const meanings = item.gloss
      .split(",")
      .map(sanitizeLine)
      .filter((m) => m !== "")
      .slice(0, keep);
    return `${sanitizeLine(item.surface)} = ${meanings.join(", ")}`;
  });
}

/** Hint lines that fit in `budget` lines, dropping the last words first; null if not even one fits. */
function fitHints(
  items: readonly TvGloss[],
  budget: number,
): { lines: string[]; dropped: number } | null {
  for (let keep = items.length; keep >= 1; keep--) {
    const lines = wrapUnits(hintUnits(items.slice(0, keep)), undefined, " · ");
    if (lines.length > 0 && lines.length <= budget) return { lines, dropped: items.length - keep };
  }
  return null;
}

const MAX_HINT_SPLIT = 3;

interface Attempt {
  parts: Part[];
  dropped: number;
}

function attempt(
  originalLines: readonly string[],
  originalText: string,
  items: readonly TvGloss[],
  count: number,
): Attempt | null {
  const pieces =
    count === 1
      ? [originalLines.slice()]
      : splitPieces(originalText, count).map((p) => wrapText(p));
  const owners = items.map((item) => pieceHolding(pieces, item.surface));
  let dropped = 0;
  const parts: Part[] = [];
  for (const [i, piece] of pieces.entries()) {
    const mine = items.filter((_, at) => owners[at] === i);
    const weight = weightOf(piece.join(" "));
    if (mine.length === 0) {
      if (piece.length > MAX_LINES) return null;
      parts.push({ lines: piece, weight });
      continue;
    }
    const hint = fitHints(mine, MAX_LINES - piece.length);
    if (hint === null) return null;
    dropped += hint.dropped;
    parts.push({ lines: [...piece, ...hint.lines], weight });
  }
  return { parts, dropped };
}

/**
 * Original with the meaning of its hard words. Each hint sits in the part whose original piece
 * holds the word. The line is split in pieces (up to 3) before any hint is dropped.
 */
export function hintParts(original: readonly string[], items: readonly TvGloss[]): Part[] {
  const originalLines = wrapAll(original);
  const originalText = original.join(" ");
  const wanted = items.slice(0, MAX_WORDS_PER_CUE);
  const plain: Part = { lines: originalLines, weight: weightOf(originalText) };
  if (wanted.length === 0)
    return originalLines.length <= MAX_LINES ? [plain] : dualParts(original, []);
  let fallback: Attempt | null = null;
  for (let count = 1; count <= MAX_PIECES; count++) {
    const got = attempt(originalLines, originalText, wanted, count);
    if (got === null) continue;
    if (got.dropped === 0) return got.parts;
    if (fallback === null || got.dropped < fallback.dropped) fallback = got;
    if (count >= MAX_HINT_SPLIT) break;
  }
  return fallback?.parts ?? dualParts(original, []);
}

/** Hints alone, in one cue of at most 3 lines; the last words are dropped when they do not fit. */
export function wordsOnlyParts(items: readonly TvGloss[], weight: number): Part[] {
  const hint = fitHints(items.slice(0, MAX_WORDS_PER_CUE), MAX_LINES_WORDS_ONLY);
  return hint === null ? [] : [{ lines: hint.lines, weight }];
}

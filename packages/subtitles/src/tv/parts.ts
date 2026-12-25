import type { Part } from "./draft";
import { MAX_LINES, MAX_LINES_WORDS_ONLY, splitPieces, wrapText, wrapUnits } from "./layout";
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

/** Original with its translation: one part if it fits, else both cut in the same number of pieces. */
export function dualParts(original: readonly string[], native: readonly string[]): Part[] {
  const originalLines = wrapAll(original);
  const nativeLines = wrapAll(native);
  const whole = [...originalLines, ...nativeLines];
  const originalText = original.join(" ");
  if (whole.length <= MAX_LINES) return [{ lines: whole, weight: weightOf(originalText) }];
  const nativeText = native.join(" ");
  for (let count = 2; count <= MAX_PIECES; count++) {
    const o = splitPieces(originalText, count);
    const n = nativeText === "" ? [] : splitPieces(nativeText, count);
    // A translation piece never gets a part of its own: surplus ones join the last original piece.
    const nativePieces =
      n.length > o.length ? [...n.slice(0, o.length - 1), n.slice(o.length - 1).join(" ")] : n;
    const parts = o.map((piece, i) => ({
      lines: [...wrapText(piece), ...wrapText(nativePieces[i] ?? "")],
      weight: weightOf(piece),
    }));
    if (parts.every((p) => p.lines.length <= MAX_LINES) || o.length < count) return parts;
  }
  return [{ lines: whole, weight: weightOf(originalText) }];
}

const lower = (text: string) => text.toLowerCase();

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
    if (lines.length <= budget) return { lines, dropped: items.length - keep };
  }
  return null;
}

const MAX_HINT_SPLIT = 3;

interface Attempt {
  parts: Part[];
  complete: boolean;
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
  const owner = (item: TvGloss) => {
    const at = pieces.findIndex((piece) => lower(piece.join(" ")).includes(lower(item.surface)));
    return at < 0 ? 0 : at;
  };
  let complete = true;
  const parts: Part[] = [];
  for (const [i, piece] of pieces.entries()) {
    const mine = items.filter((item) => owner(item) === i);
    const weight = weightOf(piece.join(" "));
    if (mine.length === 0) {
      if (piece.length > MAX_LINES) return null;
      parts.push({ lines: piece, weight });
      continue;
    }
    const hint = fitHints(mine, MAX_LINES - piece.length);
    if (hint === null) return null;
    if (hint.dropped > 0) complete = false;
    parts.push({ lines: [...piece, ...hint.lines], weight });
  }
  return { parts, complete };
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
    if (got.complete) return got.parts;
    fallback ??= got;
    if (count >= MAX_HINT_SPLIT) break;
  }
  return fallback?.parts ?? dualParts(original, []);
}

/** Hints alone, in one cue of at most 3 lines; the last words are dropped when they do not fit. */
export function wordsOnlyParts(items: readonly TvGloss[], weight: number): Part[] {
  const hint = fitHints(items.slice(0, MAX_WORDS_PER_CUE), MAX_LINES_WORDS_ONLY);
  return hint === null ? [] : [{ lines: hint.lines, weight }];
}

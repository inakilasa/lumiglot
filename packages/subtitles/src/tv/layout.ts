// Fits text on a TV: lines of at most LINE_CHARS characters, cues of at most MAX_LINES lines, and
// time for reading. 42 characters is the usual broadcast line length (readable from a sofa).
// 4 lines (2 + 2) is the usual layout of dual subtitles; a cue with only hints keeps to 3 so the
// picture stays visible.

export const LINE_CHARS = 42;
/** Lines of a cue that carries the original line (with a translation or hints). */
export const MAX_LINES = 4;
/** Lines of a cue with hints only. */
export const MAX_LINES_WORDS_ONLY = 3;
/** Target reading speed in characters per second. */
export const READING_CPS = 17;
/** Shortest time a page is shown, and the longest it is stretched to for reading. */
export const MIN_PAGE_MS = 1_000;
export const MAX_STRETCH_MS = 7_000;

/**
 * Wraps units (words, or word-gloss pairs kept together) into lines of at most `width` characters.
 * A unit longer than a line is broken at word boundaries, then hard-cut, so nothing is lost.
 */
export function wrapUnits(units: readonly string[], width = LINE_CHARS, glue = " "): string[] {
  const lines: string[] = [];
  let current = "";
  const push = (piece: string, separator: string) => {
    const joined = current === "" ? piece : `${current}${separator}${piece}`;
    if (joined.length <= width) {
      current = joined;
      return;
    }
    if (current !== "") lines.push(current);
    current = piece;
  };
  for (const unit of units) {
    if (unit.length <= width) {
      push(unit, glue);
      continue;
    }
    // Too long for a line: it gets its own lines, broken at its own spaces (never at the glue).
    if (current !== "") lines.push(current);
    current = "";
    for (const word of unit.split(" ")) {
      const chars = Array.from(word);
      for (let i = 0; i < chars.length; i += width) push(chars.slice(i, i + width).join(""), " ");
    }
    lines.push(current);
    current = "";
  }
  if (current !== "") lines.push(current);
  return lines;
}

/** Wraps a plain line at spaces. */
export const wrapText = (text: string, width = LINE_CHARS) => wrapUnits(text.split(" "), width);

/**
 * Splits text into at most `count` consecutive pieces of about equal length, cutting after
 * punctuation when one is near the ideal place, else between words. Fewer pieces when there are
 * fewer words. Joining the pieces with a space gives the text back.
 */
export function splitPieces(text: string, count: number): string[] {
  const words = text.split(" ").filter((w) => w !== "");
  const pieces = Math.max(1, Math.min(count, words.length));
  if (pieces === 1) return [words.join(" ")];
  const ends: number[] = []; // length of the text up to the end of each word
  let total = 0;
  for (const word of words) {
    total += word.length + 1;
    ends.push(total);
  }
  const cuts: number[] = []; // index of the last word of each piece but the last
  let from = 0;
  for (let j = 1; j < pieces; j++) {
    const target = (total * j) / pieces;
    let best = from;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let i = from; i <= words.length - (pieces - j) - 1; i++) {
      const bonus = /[.,;:!?…—–]$/.test(words[i] ?? "") ? total / (pieces * 4) : 0;
      const cost = Math.abs((ends[i] ?? 0) - target) - bonus;
      if (cost < bestCost) {
        bestCost = cost;
        best = i;
      }
    }
    cuts.push(best);
    from = best + 1;
  }
  const out: string[] = [];
  let start = 0;
  for (const cut of [...cuts, words.length - 1]) {
    out.push(words.slice(start, cut + 1).join(" "));
    start = cut + 1;
  }
  return out;
}

/** Splits [start, end] between parts in proportion to their weights; the last part ends at `end`. */
export function splitTime(startMs: number, endMs: number, weights: readonly number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const bounds: number[] = [startMs];
  let acc = 0;
  for (const w of weights.slice(0, -1)) {
    acc += w;
    bounds.push(startMs + Math.round(((endMs - startMs) * acc) / total));
  }
  bounds.push(endMs);
  return bounds;
}

/** Time a page needs to be read, within [MIN_PAGE_MS, MAX_STRETCH_MS]. */
export function readingTimeMs(lines: readonly string[]): number {
  const chars = lines.join(" ").length;
  return Math.min(MAX_STRETCH_MS, Math.max(MIN_PAGE_MS, Math.ceil((chars / READING_CPS) * 1000)));
}

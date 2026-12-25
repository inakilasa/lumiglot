// Fits text on a TV: lines of at most LINE_CHARS characters, cues of at most MAX_LINES lines, and
// time for reading. 42 characters is the usual broadcast line length (readable from a sofa);
// 3 lines leave the picture visible while still holding a line, a translation and a hint.

export const LINE_CHARS = 42;
export const MAX_LINES = 3;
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

/** Lines grouped in pages of at most MAX_LINES; a page break goes where a block ends if it can. */
export function paginate(blocks: readonly (readonly string[])[]): string[][] {
  const pages: string[][] = [];
  let page: string[] = [];
  const flush = () => {
    if (page.length > 0) pages.push(page);
    page = [];
  };
  for (const block of blocks) {
    if (page.length > 0 && page.length + block.length > MAX_LINES && block.length <= MAX_LINES) {
      flush();
    }
    for (const line of block) {
      if (page.length === MAX_LINES) flush();
      page.push(line);
    }
  }
  flush();
  return pages;
}

/** Splits [start, end) between pages in proportion to their length; the last page ends at `end`. */
export function splitTime(startMs: number, endMs: number, pages: readonly string[][]): number[] {
  const weights = pages.map((p) => p.join("").length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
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

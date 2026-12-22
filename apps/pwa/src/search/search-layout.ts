import { transcriptWords } from "@lumiglot/sync";

export const MAX_LINE_CHARS = 64;

/** Position on the timeline in percent (0..100). */
export function timelinePercent(mediaMs: number, filmMs: number): number {
  if (!(filmMs > 0)) return 0;
  return Math.min(100, Math.max(0, (mediaMs / filmMs) * 100));
}

/**
 * Rows for time labels so that neighbours closer than `gap` percent never overlap: each label
 * takes the first row whose last label is far enough. Same order in, same order out.
 */
export function labelRows(percents: readonly number[], gap: number, maxRows = 4): number[] {
  const lastInRow: number[] = [];
  const order = percents.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  const rows = new Array<number>(percents.length).fill(0);
  for (const { p, i } of order) {
    let row = lastInRow.findIndex((last) => p - last >= gap);
    if (row < 0) row = lastInRow.length < maxRows ? lastInRow.length : maxRows - 1;
    lastInRow[row] = p;
    rows[i] = row;
  }
  return rows;
}

export interface LinePart {
  text: string;
  hit: boolean;
}

/**
 * A short piece of `line` around the first matched word, split so the matched words can be
 * highlighted. Plain text only: the parts are rendered as text nodes.
 */
export function highlightLine(
  line: string,
  matched: readonly string[],
  maxChars = MAX_LINE_CHARS,
): LinePart[] {
  const flat = line.replace(/\s+/g, " ").trim();
  const wanted = new Set(matched);
  const pieces = flat.split(/(\s+)/).filter((s) => s !== "");
  const isHit = (s: string) => transcriptWords(s).some((w) => wanted.has(w));
  const firstHit = pieces.findIndex((s) => isHit(s));
  let start = Math.max(0, firstHit < 0 ? 0 : firstHit - 4);
  let used = 0;
  const parts: LinePart[] = [];
  if (start > 0) parts.push({ text: "… ", hit: false });
  for (; start < pieces.length; start++) {
    const piece = (pieces[start] ?? "").slice(0, maxChars);
    if (used + piece.length > maxChars) {
      parts.push({ text: "…", hit: false });
      break;
    }
    used += piece.length;
    const last = parts[parts.length - 1];
    const hit = isHit(piece);
    if (last && last.hit === hit) last.text += piece;
    else parts.push({ text: piece, hit });
  }
  return parts;
}

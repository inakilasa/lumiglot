// Finding the line for a moment of the film, and splitting it into words to tap.
import type { Film, Line, Word } from "./schemas";

/** The film with its lines at the time they are said. */
export function moveFilm(film: Film, offsetMs: number): Film {
  if (offsetMs === 0) return film;
  return {
    ...film,
    lines: film.lines.map((line) => ({
      ...line,
      startMs: line.startMs + offsetMs,
      endMs: line.endMs + offsetMs,
    })),
    keyWords: film.keyWords.map((word) => ({ ...word, startMs: word.startMs + offsetMs })),
  };
}

/** Index of the last line that has started, or -1 before the first. Lines are in order of start. */
export function startedLine(lines: readonly Line[], ms: number): number {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((lines[middle]?.startMs ?? 0) <= ms) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** The line being said now, or null in a silence. */
export function lineNow(lines: readonly Line[], ms: number): Line | null {
  const line = lines[startedLine(lines, ms)];
  return line && ms < line.endMs ? line : null;
}

/** Where to go for "previous line": the start of this one, or the one before if it has just begun. */
export function previousStart(lines: readonly Line[], ms: number, graceMs = 1_500): number {
  const index = startedLine(lines, ms);
  const line = lines[index];
  if (!line) return 0;
  return ms - line.startMs > graceMs ? line.startMs : (lines[index - 1]?.startMs ?? line.startMs);
}

export function nextStart(lines: readonly Line[], ms: number): number | null {
  return lines[startedLine(lines, ms) + 1]?.startMs ?? null;
}

export interface LinePart {
  text: string;
  /** Where the word starts in the line. */
  index: number;
  isWord: boolean;
  /** The hard word or expression this part belongs to. */
  hard: Word | null;
}

// No \p{…}: some TV browsers do not know it.
const PARTS = /[^\s.,;:!?¡¿…"“”«»()[\]{}<>♪*/—–]+|[\s.,;:!?¡¿…"“”«»()[\]{}<>♪*/—–]+/g;
const SEPARATOR = /^[\s.,;:!?¡¿…"“”«»()[\]{}<>♪*/—–]/;

const SURFACE_BREAK = /[\s.,;:!?¡¿…"“”—–-]+/;

const bare = (text: string) =>
  text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/^[-']+|[-']+$/g, "");

function markWord(parts: LinePart[], word: Word): void {
  const wanted = word.surface
    .split(SURFACE_BREAK)
    .map(bare)
    .filter((text) => text !== "");
  const words = parts.filter((part) => part.isWord);
  const start = words.findIndex((_, at) =>
    wanted.every((text, offset) => {
      const part = words[at + offset];
      return part !== undefined && !part.hard && bare(part.text).split("-").includes(text);
    }),
  );
  if (start < 0) return;
  for (const part of words.slice(start, start + wanted.length)) part.hard = word;
}

/** The line in pieces; joining their text gives it back. Known words are not marked. */
export function lineParts(
  line: Pick<Line, "text" | "words">,
  known: ReadonlySet<string>,
): LinePart[] {
  const parts: LinePart[] = [];
  let index = 0;
  for (const text of line.text.match(PARTS) ?? []) {
    // Where the word itself starts: dialogue dashes and quotes ("-What") are not part of it.
    const lead = /^['’-]*/.exec(text)?.[0].length ?? 0;
    parts.push({
      text,
      index: index + (lead < text.length ? lead : 0),
      isWord: !SEPARATOR.test(text) && /[^\d'-]/.test(text),
      hard: null,
    });
    index += text.length;
  }
  for (const word of line.words) if (!known.has(word.key)) markWord(parts, word);
  return parts;
}

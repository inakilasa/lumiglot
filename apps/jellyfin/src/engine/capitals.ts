// Hard words in plain subtitles, which have no colour in many apps: the word goes in capitals and
// its meaning below, on a line of its own that stays while the lines change.
import type { Cue } from "@lumiglot/core";
import { LINE_CHARS } from "@lumiglot/subtitles";
import { lineParts } from "../shared/lines";
import type { Line, Word } from "../shared/schemas";
import { cardsInOrder, type WordCard } from "../shared/word-cards";

const KNOWN: ReadonlySet<string> = new Set();
/** A shorter stretch of time would only be seen as a blink. */
const MIN_PIECE_MS = 200;

/** The line with these words in capitals. */
export const inCapitals = (text: string, words: Word[]): string =>
  lineParts({ text, words }, KNOWN)
    .map((part) => (part.hard ? part.text.toUpperCase() : part.text))
    .join("");

/** The text of every line, with the words that are explained with it in capitals. */
export function withCapitals(lines: readonly Line[], cards: readonly WordCard[]): string[] {
  const shownAt = cardsInOrder(cards);
  return lines.map(({ startMs, text, words }) => {
    const shown = shownAt(startMs);
    return inCapitals(
      text,
      words.filter((word) => shown.some((card) => card.key === word.key)),
    );
  });
}

/** One line of text: as many meanings as fit. */
function explain({ surface, gloss }: WordCard): string {
  const clean = (text: string) => text.replace(/[<>\r\n]+/g, " ").trim();
  const head = `${clean(surface).toUpperCase()} =`;
  let text = "";
  for (const meaning of gloss.split(",").map(clean)) {
    const longer = text === "" ? `${head} ${meaning}` : `${text}, ${meaning}`;
    if (text !== "" && longer.length > LINE_CHARS) break;
    text = longer;
  }
  return text;
}

/** Cuts the film's time where a line or a meaning changes: players show one subtitle at a time. */
export function addCards(cues: readonly Cue[], cards: readonly WordCard[]): Cue[] {
  const times = [...cues, ...cards].flatMap(({ startMs, endMs }) => [startMs, endMs]);
  const changes = [...new Set(times)].sort((a, b) => a - b);
  const out: Cue[] = [];
  let cueAt = 0;
  const shownAt = cardsInOrder(cards);
  for (const [i, startMs] of changes.entries()) {
    const endMs = changes[i + 1];
    if (endMs === undefined) break;
    while ((cues[cueAt]?.endMs ?? Number.POSITIVE_INFINITY) <= startMs) cueAt += 1;
    const cue = cues[cueAt];
    const said = cue && cue.startMs <= startMs ? [cue.text] : [];
    const meanings = shownAt(startMs).map(explain);
    const text = [...said, ...meanings].join("\n");
    const last = out.at(-1);
    const isNext = last !== undefined && last.endMs === startMs;
    if (isNext && (last.text === text || endMs - startMs < MIN_PIECE_MS)) last.endMs = endMs;
    else if (text !== "") out.push({ id: String(out.length + 1), startMs, endMs, text });
  }
  return out;
}

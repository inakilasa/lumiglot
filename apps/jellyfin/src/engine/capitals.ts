// Hard words in plain subtitles, which have no colour in many apps: the word goes in capitals and
// its meaning below, on a line of its own that stays while the lines change.
import type { Cue } from "@lumiglot/core";
import { LINE_CHARS } from "@lumiglot/subtitles";
import { lineParts } from "../shared/lines";
import type { Line, Word } from "../shared/schemas";
import { shownInOrder, type WordCard } from "../shared/word-cards";
import { layOut } from "./lay-out";

const KNOWN: ReadonlySet<string> = new Set();

/** The line with these words in capitals. */
export const inCapitals = (text: string, words: Word[]): string =>
  lineParts({ text, words }, KNOWN)
    .map((part) => (part.hard ? part.text.toUpperCase() : part.text))
    .join("");

/** The text of every line, with the words that are explained with it in capitals. */
export function withCapitals(lines: readonly Line[], cards: readonly WordCard[]): string[] {
  const shownAt = shownInOrder(cards);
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

/** The lines with the meanings of their hard words below, which stay longer. */
export const addCards = (cues: readonly Cue[], cards: readonly WordCard[]): Cue[] =>
  layOut(cues, cards, (cue, shown) =>
    [...(cue ? [cue.text] : []), ...shown.map(explain)].join("\n"),
  );

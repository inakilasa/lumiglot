// The mode with two languages in plain subtitles: the line, an empty row, and the translations.
import type { Cue } from "@lumiglot/core";
import { MAX_LINES, sanitizeText, wrapText } from "@lumiglot/subtitles";
import type { Line } from "../shared/schemas";
import {
  speakers,
  type Translation,
  translationCards,
  translationsOf,
} from "../shared/translation-cards";
import { layOut } from "./lay-out";

/** Looks empty. A row with nothing in it would end the subtitle in the file. */
export const EMPTY_ROW = "\u00a0";

const rows = (text: string): string[] =>
  speakers(sanitizeText(text).join("\n")).flatMap((said) => wrapText(said));

/** A translation too long for the screen goes in turns, in its own time. */
function inTurns({ startMs, endMs, text }: Translation): Translation[] {
  const all = rows(text);
  const turns = Math.ceil(all.length / MAX_LINES);
  const at = (turn: number) => Math.round(startMs + ((endMs - startMs) * turn) / turns);
  return Array.from({ length: turns }, (_, turn) => ({
    startMs: at(turn),
    endMs: at(turn + 1),
    text: all.slice(turn * MAX_LINES, (turn + 1) * MAX_LINES).join("\n"),
  }));
}

/** The translations as the TV shows them, already in rows. */
export const tvTranslations = (lines: readonly Line[]): Translation[] =>
  translationCards(lines, translationsOf(lines).flatMap(inTurns));

/** What is read at one moment: the older one leaves when both would fill the screen. */
export function shownRows(cards: readonly Translation[]): string[] {
  const all = cards.map((card) => card.text.split("\n"));
  const newest = all.at(-1) ?? [];
  return all.flat().length <= MAX_LINES ? all.flat() : newest;
}

/** The lines of the film with their translations below, which stay longer. */
export const addTranslations = (cues: readonly Cue[], cards: readonly Translation[]): Cue[] =>
  layOut(cues, cards, (cue, shown) => {
    const below = shownRows(shown);
    const gap = cue && below.length > 0 ? [EMPTY_ROW] : [];
    return [...(cue ? [cue.text] : []), ...gap, ...below].join("\n");
  });

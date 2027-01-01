// The translation in the mode with two languages: it comes with its line and stays after it, so
// there is time to read it. The TV files and the layer over the film follow the same rules.
import { leaveAt, MAX_CARDS, type Timed } from "./word-cards";

/** How long a translation stays once its line has been said. */
export const TRANSLATION_STAY_MS = 4_000;

export interface Translation extends Timed {
  text: string;
}

/** The translations of a film. Lines in a row that share one are said as one. */
export function translationsOf(lines: readonly (Timed & { native: string })[]): Translation[] {
  const out: Translation[] = [];
  for (const { startMs, endMs, native } of lines) {
    const text = native.trim();
    if (text === "") continue;
    const last = out.at(-1);
    if (last?.text === text && startMs - last.endMs < TRANSLATION_STAY_MS) {
      last.endMs = Math.max(last.endMs, endMs);
    } else out.push({ startMs, endMs, text });
  }
  return out;
}

/** With the time each one leaves: two at once at most, a third takes the oldest away. */
export const translationCards = (
  lines: readonly Timed[],
  translations: readonly Translation[],
): Translation[] => {
  let from = 0;
  return translations.map((card, i) => {
    while ((lines[from]?.startMs ?? Number.POSITIVE_INFINITY) < card.startMs) from += 1;
    const pushedOut = translations[i + MAX_CARDS]?.startMs ?? Number.POSITIVE_INFINITY;
    const endMs = Math.min(leaveAt(lines, from, card.endMs + TRANSLATION_STAY_MS), pushedOut);
    return { ...card, endMs: Math.max(endMs, card.startMs) };
  });
};

/** One text per speaker, each with its dash: it tells one translation from the next. */
export function speakers(text: string): string[] {
  const out: string[] = [];
  for (const row of text.split(/[\r\n]+/).map((part) => part.trim())) {
    if (row === "") continue;
    const said = row.replace(/^[-–—]\s*/, "");
    if (out.length === 0 || said !== row) out.push(`– ${said}`);
    else out.push(`${out.pop()} ${said}`);
  }
  return out;
}

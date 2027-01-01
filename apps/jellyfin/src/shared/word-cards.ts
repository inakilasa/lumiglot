// The hard words with their meaning: each comes with its line and stays after it, so there is time
// to read it. The TV files and the layer over the film follow the same rules.
import type { Line, Word } from "./schemas";

/** Longest time a meaning stays, counted from the last time its word was said. */
export const STAY_MS = 10_000;
/** More would fill the screen: when a third comes, the oldest goes. */
export const MAX_CARDS = 2;
/** Leaves together with a line that changes this close to its time: one change instead of two. */
const SNAP_MS = 1_000;

export type Timed = Pick<Line, "startMs" | "endMs">;
type TimedLine = Pick<Line, "startMs" | "endMs" | "words">;

export interface WordCard extends Word {
  startMs: number;
  endMs: number;
  /** 0 or 1: two words shown together never share it. */
  place: number;
}

/** When a card leaves: at its limit, or with the line that changes just before. */
export function leaveAt(lines: readonly Timed[], from: number, limit: number): number {
  let end = limit;
  for (let i = from; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.startMs > limit) break;
    for (const change of [line.startMs, line.endMs]) {
      if (change <= limit && change >= limit - SNAP_MS) end = Math.min(end, change);
    }
  }
  return end;
}

/** Every word of the film with its time and place. Lines are in order of start. */
export function wordCards(
  lines: readonly TimedLine[],
  known: ReadonlySet<string> = new Set(),
): WordCard[] {
  const cards: WordCard[] = [];
  let shown: WordCard[] = [];
  lines.forEach(({ startMs, words }, index) => {
    const wanted = words.filter((word) => !known.has(word.key)).slice(0, MAX_CARDS);
    shown = shown.filter((card) => card.endMs > startMs);
    const keys = new Set(wanted.map((word) => word.key));
    for (const word of wanted) {
      const endMs = leaveAt(lines, index, startMs + STAY_MS);
      const same = shown.find((card) => card.key === word.key);
      if (same) {
        same.endMs = endMs;
        // Said again: now it is the newest.
        shown = [...shown.filter((card) => card !== same), same];
        continue;
      }
      if (shown.length === MAX_CARDS) {
        // Never one of this same line: there are at most as many as places.
        const oldest = shown.find((card) => !keys.has(card.key));
        if (oldest) oldest.endMs = startMs;
        shown = shown.filter((card) => card !== oldest);
      }
      const place = shown.some((card) => card.place === 0) ? 1 : 0;
      const card = { ...word, startMs, endMs, place };
      shown.push(card);
      cards.push(card);
    }
  });
  return cards;
}

/** The cards shown at each moment, for a whole film in one pass: ask for times in order. */
export function shownInOrder<Card extends Timed>(cards: readonly Card[]): (ms: number) => Card[] {
  let next = 0;
  let active: Card[] = [];
  return (ms) => {
    for (let card = cards[next]; card && card.startMs <= ms; card = cards[next]) {
      active.push(card);
      next += 1;
    }
    active = active.filter((card) => ms < card.endMs);
    return active;
  };
}

/** The cards shown at a moment, in the order they came. */
export const cardsNow = <Card extends Timed>(cards: readonly Card[], ms: number): Card[] =>
  cards.filter((card) => card.startMs <= ms && ms < card.endMs);

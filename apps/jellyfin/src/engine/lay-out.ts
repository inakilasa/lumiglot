// Lines and the texts that stay longer than them, as subtitles one after another: players show
// one at a time.
import type { Cue } from "@lumiglot/core";
import { shownInOrder, type Timed } from "../shared/word-cards";

/** A shorter stretch of time would only be seen as a blink. */
const MIN_PIECE_MS = 200;

/** Cuts the film's time where a line or a card changes. Cues and cards are in order of start. */
export function layOut<Said extends Timed, Card extends Timed>(
  cues: readonly Said[],
  cards: readonly Card[],
  write: (cue: Said | null, shown: readonly Card[]) => string,
): Cue[] {
  const times = [...cues, ...cards].flatMap(({ startMs, endMs }) => [startMs, endMs]);
  const changes = [...new Set(times)].sort((a, b) => a - b);
  const out: Cue[] = [];
  let cueAt = 0;
  const shownAt = shownInOrder(cards);
  for (const [i, startMs] of changes.entries()) {
    const endMs = changes[i + 1];
    if (endMs === undefined) break;
    while ((cues[cueAt]?.endMs ?? Number.POSITIVE_INFINITY) <= startMs) cueAt += 1;
    const cue = cues[cueAt];
    const text = write(cue && cue.startMs <= startMs ? cue : null, shownAt(startMs));
    const last = out.at(-1);
    const isNext = last !== undefined && last.endMs === startMs;
    if (isNext && (last.text === text || endMs - startMs < MIN_PIECE_MS)) last.endMs = endMs;
    else if (text !== "") out.push({ id: String(out.length + 1), startMs, endMs, text });
  }
  return out;
}

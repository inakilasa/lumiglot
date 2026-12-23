import type { Cue } from "@lumiglot/core";

export interface RecentLine {
  cue: Cue;
  /** Position in the whole track (the word panel names lines by it). */
  index: number;
}

/** Index of the last cue that has started by `timeMs` (cues are in time order), or -1. */
export function lastStarted(cues: readonly Cue[], timeMs: number): number {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((cues[mid]?.startMs ?? 0) <= timeMs) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

/** `count` lines ending at `last`, oldest first (the newest is last). */
export function linesUpTo(cues: readonly Cue[], last: number, count: number): RecentLine[] {
  const lines: RecentLine[] = [];
  for (let index = Math.max(0, last - count + 1); index <= last; index++) {
    const cue = cues[index];
    if (cue) lines.push({ cue, index });
  }
  return lines;
}

export const recentLines = (cues: readonly Cue[], timeMs: number, count: number): RecentLine[] =>
  linesUpTo(cues, lastStarted(cues, timeMs), count);

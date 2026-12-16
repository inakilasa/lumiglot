import type { Cue } from "@lumiglot/core";

/** Linear time correction: `mapped = sourceMs * scale + offsetMs`. */
export interface TimeMap {
  scale: number;
  offsetMs: number;
}

export const IDENTITY_TIME_MAP: TimeMap = { scale: 1, offsetMs: 0 };

export function offsetTimeMap(offsetMs: number): TimeMap {
  if (!Number.isFinite(offsetMs)) throw new RangeError("Offset must be a finite number");
  return { scale: 1, offsetMs };
}

/**
 * Subtitles timed for a `fromFps` release played against a `toFps` release (e.g. 23.976 → 25
 * PAL speed-up): the same frame comes earlier in the faster video, so times scale by from/to.
 */
export function fpsTimeMap(fromFps: number, toFps: number): TimeMap {
  const valid = (fps: number) => Number.isFinite(fps) && fps > 0;
  if (!(valid(fromFps) && valid(toFps))) throw new RangeError("Frame rates must be positive");
  return { scale: fromFps / toFps, offsetMs: 0 };
}

/** The map that sends two subtitle times to two observed media times (offset + drift). */
export function timeMapFromPoints(
  a: { sourceMs: number; targetMs: number },
  b: { sourceMs: number; targetMs: number },
): TimeMap {
  if (a.sourceMs === b.sourceMs) throw new RangeError("Sync points need different source times");
  const scale = (b.targetMs - a.targetMs) / (b.sourceMs - a.sourceMs);
  if (!(Number.isFinite(scale) && scale > 0)) {
    throw new RangeError("Sync points must keep time moving forward");
  }
  return { scale, offsetMs: a.targetMs - a.sourceMs * scale };
}

export function mapTime(ms: number, map: TimeMap): number {
  return Math.round(ms * map.scale + map.offsetMs) + 0; // + 0 turns -0 into 0
}

/** New cues with corrected times. Cues that end before 0 are dropped; starts clamp to 0. */
export function applyTimeMap(cues: readonly Cue[], map: TimeMap): Cue[] {
  const result: Cue[] = [];
  for (const cue of cues) {
    const endMs = mapTime(cue.endMs, map);
    if (endMs < 0) continue;
    result.push({ ...cue, startMs: Math.max(0, mapTime(cue.startMs, map)), endMs });
  }
  return result;
}

/** Index of the last cue (sorted by start) that started at or before `timeMs`, or -1. O(log n). */
export function lastStartedCueIndex(cues: readonly Cue[], timeMs: number): number {
  let low = 0;
  let high = cues.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    // `mid` is always in range; the fallback only satisfies noUncheckedIndexedAccess.
    if ((cues[mid]?.startMs ?? Number.POSITIVE_INFINITY) <= timeMs) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/**
 * Index of the cue on screen at `timeMs`: the latest-started cue that has not ended, or -1.
 * `endMs` is inclusive. O(log n). With overlapping cues, an earlier long cue hidden behind a later one is not returned.
 */
export function activeCueIndex(cues: readonly Cue[], timeMs: number): number {
  const index = lastStartedCueIndex(cues, timeMs);
  const cue = cues[index];
  return cue !== undefined && timeMs <= cue.endMs ? index : -1;
}

/** Indices of the lines a reader sees at `timeMs`; -1 means none. */
export interface VisibleLines {
  previous: number;
  current: number;
}

/**
 * Current line plus the one before it. Between lines, `current` is -1 and the line that just
 * ended stays as `previous`, so the reader keeps context during silences.
 */
export function visibleLines(cues: readonly Cue[], timeMs: number): VisibleLines {
  return linesAround(cues, activeCueIndex(cues, timeMs), timeMs);
}

/** Same as {@link visibleLines} but pinned to cue `current` (e.g. while the view is frozen). */
export function linesAround(cues: readonly Cue[], current: number, timeMs: number): VisibleLines {
  if (current >= 0) return { previous: current - 1, current };
  return { previous: lastStartedCueIndex(cues, timeMs), current: -1 };
}

import type { Cue } from "@lumiglot/core";
import { MAX_LINES, readingTimeMs, splitTime } from "./layout";

/** What a TV shows at once: lines (original with its translation or hints) and the share of time it gets. */
export interface Part {
  lines: string[];
  /** Length of its original text: parts of one cue share the time by it. */
  weight: number;
}

/** A cue before it is cut into parts. */
export interface Draft {
  startMs: number;
  endMs: number;
  parts: Part[];
}

/** A cue that overlaps the next by less than this is merged with it instead of being trimmed. */
const MIN_KEPT_MS = 300;

/** Simultaneous lines share a screen when they fit (one part each); otherwise null. */
function joinParts(a: Part[], b: Part[]): Part[] | null {
  const [one, two] = [a[0], b[0]];
  if (
    a.length === 1 &&
    b.length === 1 &&
    one &&
    two &&
    one.lines.length + two.lines.length <= MAX_LINES
  ) {
    return [{ lines: [...one.lines, ...two.lines], weight: one.weight + two.weight }];
  }
  return null;
}

/** Sorted drafts with no overlap: a long overlap trims the earlier one, a short one joins the two. */
export function removeOverlaps(input: readonly Draft[]): Draft[] {
  const sorted = [...input].sort((a, b) => a.startMs - b.startMs);
  const out: Draft[] = [];
  for (const draft of sorted) {
    const prev = out.at(-1);
    if (prev === undefined || draft.startMs >= prev.endMs) {
      out.push({ ...draft, endMs: Math.max(draft.endMs, draft.startMs + 1) });
    } else if (draft.startMs - prev.startMs >= MIN_KEPT_MS) {
      prev.endMs = draft.startMs;
      out.push({ ...draft, endMs: Math.max(draft.endMs, draft.startMs + 1) });
    } else {
      const joined = joinParts(prev.parts, draft.parts);
      if (joined !== null) {
        prev.parts = joined;
        prev.endMs = Math.max(prev.endMs, draft.endMs);
      } else {
        // Cannot share one screen: the second starts when the first ends.
        const startMs = prev.endMs;
        out.push({ ...draft, startMs, endMs: Math.max(draft.endMs, startMs + 1) });
      }
    }
  }
  return out;
}

/**
 * Cues for a TV: one per part, times shared by the length of each original, the whole stretched
 * for reading up to the next cue (never shortened: the original stays until its own end).
 */
export function draftsToCues(drafts: readonly Draft[]): Cue[] {
  const cues: Cue[] = [];
  drafts.forEach((draft, i) => {
    const { parts } = draft;
    if (parts.length === 0) return;
    const next = drafts[i + 1]?.startMs ?? Number.POSITIVE_INFINITY;
    const needed = parts.reduce((sum, part) => sum + readingTimeMs(part.lines), 0);
    const endMs = Math.max(draft.endMs, Math.min(draft.startMs + needed, next));
    const room = Math.max(endMs, draft.startMs + parts.length);
    const bounds = splitTime(
      draft.startMs,
      room,
      parts.map((p) => p.weight),
    );
    let previousStop = draft.startMs;
    parts.forEach((part, p) => {
      const startMs = Math.max(bounds[p] ?? draft.startMs, previousStop);
      const stop = Math.max(bounds[p + 1] ?? room, startMs + 1);
      previousStop = stop;
      cues.push({ id: String(cues.length + 1), startMs, endMs: stop, text: part.lines.join("\n") });
    });
  });
  return cues;
}

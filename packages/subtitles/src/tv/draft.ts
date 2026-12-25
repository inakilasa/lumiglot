import type { Cue } from "@lumiglot/core";
import { paginate, readingTimeMs, splitTime } from "./layout";

/** A cue before it is cut into pages: blocks of already wrapped lines (original, translation, hint). */
export interface Draft {
  startMs: number;
  endMs: number;
  blocks: string[][];
}

/** A cue that overlaps the next by less than this is merged with it instead of being trimmed. */
const MIN_KEPT_MS = 300;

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
      prev.blocks = [...prev.blocks, ...draft.blocks];
      prev.endMs = Math.max(prev.endMs, draft.endMs);
    }
  }
  return out;
}

/** Cues for a TV: pages of at most 3 lines, times shared out, each shown long enough to read. */
export function draftsToCues(drafts: readonly Draft[]): Cue[] {
  const cues: Cue[] = [];
  drafts.forEach((draft, i) => {
    const pages = paginate(draft.blocks);
    if (pages.length === 0) return;
    const next = drafts[i + 1]?.startMs ?? Number.POSITIVE_INFINITY;
    const needed = pages.reduce((sum, page) => sum + readingTimeMs(page), 0);
    const wanted = Math.min(draft.startMs + needed, next);
    const endMs = Math.max(draft.endMs, wanted);
    const room = Math.max(endMs, draft.startMs + pages.length);
    const bounds = splitTime(draft.startMs, room, pages);
    let previousStop = draft.startMs;
    pages.forEach((page, p) => {
      const startMs = Math.max(bounds[p] ?? draft.startMs, previousStop);
      const stop = Math.max(bounds[p + 1] ?? room, startMs + 1);
      previousStop = stop;
      cues.push({ id: String(cues.length + 1), startMs, endMs: stop, text: page.join("\n") });
    });
  });
  return cues;
}

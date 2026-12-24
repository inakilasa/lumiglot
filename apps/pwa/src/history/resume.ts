// Opening a remembered title again without any network request (M7d-T2): everything comes from IndexedDB.
import { type HistoryEntry, type StoredTrack, trackSchema } from "@lumiglot/core";
import { studyDb } from "../data/db";
import type { WatchContext } from "../watch/search-state";
import { candidateOf, selectionOf } from "./entry";

export interface Resumable {
  track: StoredTrack;
  context: WatchContext;
}

/** The saved track and how it was chosen; null when the track is gone or unreadable (search again). */
export async function loadResumable(entry: HistoryEntry): Promise<Resumable | null> {
  try {
    const parsed = trackSchema.safeParse(await studyDb().tracks.get(entry.trackId));
    if (!parsed.success) return null;
    const context: WatchContext = {
      selection: selectionOf(entry),
      lang: parsed.data.lang,
      candidate: candidateOf(entry),
    };
    return { track: parsed.data, context };
  } catch {
    return null;
  }
}

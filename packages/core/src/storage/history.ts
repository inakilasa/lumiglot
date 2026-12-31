// Watch history operations (M7d-T2). The table and its schema: see history-schema.ts.
import type { LumiglotDb } from "./db";
import {
  HISTORY_LIMIT,
  type HistoryEntry,
  type HistoryInput,
  historyEntrySchema,
  MAX_POSITION_MS,
  posterSchema,
} from "./history-schema";

/** One entry per catalog title (a series keeps one entry whatever the episode); files by track. */
export function historyId(
  input: Pick<HistoryInput, "kind" | "providerId" | "catalogId" | "trackId">,
) {
  return input.kind === "file" || !input.providerId || !input.catalogId
    ? `file:${input.trackId}`
    : `${input.providerId}:${input.kind}:${input.catalogId}`;
}

/** Newest first. Rows that fail validation are skipped (never thrown at the screen). */
export async function listHistory(db: LumiglotDb): Promise<HistoryEntry[]> {
  const rows = await db.history.orderBy("lastOpenedAt").reverse().toArray();
  return rows.flatMap((row) => {
    const parsed = historyEntrySchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Creates or updates the entry for what was just opened, then drops the oldest beyond the limit. */
export async function recordWatch(
  db: LumiglotDb,
  input: HistoryInput,
  now: number,
  options: { keepPosition?: boolean } = {},
): Promise<HistoryEntry> {
  const id = historyId(input);
  const entry = historyEntrySchema.parse({ ...input, id, lastOpenedAt: now });
  await db.transaction("rw", db.history, async () => {
    // Same film again with other subtitles: where it was stays.
    const before = await db.history.get(id);
    const kept = options.keepPosition ? before?.positionMs : undefined;
    if (entry.positionMs === undefined && kept !== undefined) entry.positionMs = kept;
    const { data: poster } = posterSchema.safeParse(before?.poster);
    if (entry.poster === undefined && poster !== undefined) entry.poster = poster;
    await db.history.put(entry);
    const extra = (await db.history.count()) - HISTORY_LIMIT;
    if (extra > 0) {
      const oldest = await db.history.orderBy("lastOpenedAt").limit(extra).primaryKeys();
      await db.history.bulkDelete(oldest);
    }
  });
  return entry;
}

/** Remembers where the film was; the entry keeps its place in the list. */
export async function savePosition(db: LumiglotDb, entryId: string, positionMs: number) {
  const position = Math.min(Math.max(0, Math.round(positionMs)), MAX_POSITION_MS);
  await db.history.update(entryId, { positionMs: position });
}

/** A poster found later for a title saved without one; anything but a poster path is refused. */
export async function savePoster(db: LumiglotDb, entryId: string, poster: string) {
  await db.history.update(entryId, { poster: posterSchema.parse(poster) });
}

/** Removes entries only. Saved subtitle tracks stay: they may be used by saved words and cards. */
export async function removeHistoryEntry(db: LumiglotDb, entryId: string): Promise<void> {
  await db.history.delete(entryId);
}

export async function clearHistory(db: LumiglotDb): Promise<void> {
  await db.history.clear();
}

/** Puts back an entry the learner just removed (undo); validated like any stored row. */
export async function restoreHistoryEntry(db: LumiglotDb, entry: unknown): Promise<void> {
  await db.history.put(historyEntrySchema.parse(entry));
}

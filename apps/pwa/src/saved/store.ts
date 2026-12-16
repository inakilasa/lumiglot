// Saved words/phrases in the study database.
import {
  type LumiglotDb,
  newSavedItem,
  type SavedItem,
  type SaveRequest,
  savedItemFingerprint,
  savedItemSchema,
} from "@lumiglot/core";
import { sha256Hex } from "../data/db";

/** Saves (or refreshes) a word/phrase with its line; same word + same line keeps one record. */
export async function saveItem(
  db: LumiglotDb,
  request: SaveRequest,
  now = Date.now(),
): Promise<SavedItem> {
  const id = `${request.lang}:${await sha256Hex(savedItemFingerprint(request))}`;
  const item = newSavedItem(request, id, now);
  await db.saved.put(item);
  return item;
}

const MAX_LISTED = 1000;

/** Newest first; records that fail validation are skipped, not shown. */
export async function listSaved(db: LumiglotDb): Promise<SavedItem[]> {
  const rows = await db.saved.orderBy("createdAt").reverse().limit(MAX_LISTED).toArray();
  return rows.flatMap((row) => {
    const parsed = savedItemSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

export function removeSaved(db: LumiglotDb, id: string): Promise<void> {
  return db.saved.delete(id);
}

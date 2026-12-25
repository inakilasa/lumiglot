// "Add words": merge saved words from a file into what the learner already has. Never deletes or
// replaces: an existing word keeps its text, line, date and review schedule (cards are not touched).
import { z } from "zod";
import { BACKUP_FORMAT, BACKUP_VERSION } from "./backup";
import type { LumiglotDb } from "./db";
import { type SavedItem, savedItemSchema } from "./schema";

/** Same ceiling as a backup, so a file the extension or the app exported is never refused. */
export const MAX_IMPORT_WORDS = 50_000;

/** What the file holds. Other tables of a full backup are ignored on purpose. */
const fileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  tables: z.object({ saved: z.array(z.unknown()).max(MAX_IMPORT_WORDS) }),
});

export interface ParsedWords {
  items: SavedItem[];
  /** Records that were not valid and were left out. */
  unreadable: number;
  /** The file also has other data (a full backup): none of it is used. */
  hasOtherData: boolean;
}

/** Thrown when the file is not a Lumiglot file at all; carries no values from it. */
export class WordsFileError extends Error {
  constructor() {
    super("Not a Lumiglot words file");
    this.name = "WordsFileError";
  }
}

const OTHER_TABLES = ["profiles", "lexemes", "cards", "tracks", "analyses", "history"] as const;

/**
 * Reads the saved words of an untrusted, already JSON-parsed file. Rows are validated one by one;
 * a repeated id inside the file counts once. Throws WordsFileError when it is not our format.
 */
export function parseWordsFile(input: unknown): ParsedWords {
  const file = fileSchema.safeParse(input);
  if (!file.success) throw new WordsFileError();
  const seen = new Set<string>();
  const items: SavedItem[] = [];
  let unreadable = 0;
  for (const row of file.data.tables.saved) {
    const parsed = savedItemSchema.safeParse(row);
    if (!parsed.success) unreadable += 1;
    else if (!seen.has(parsed.data.id)) {
      seen.add(parsed.data.id);
      items.push(parsed.data);
    }
  }
  const tables: Record<string, unknown> = (input as { tables: Record<string, unknown> }).tables;
  const hasOtherData = OTHER_TABLES.some((name) => {
    const rows = tables[name];
    return Array.isArray(rows) && rows.length > 0;
  });
  return { items, unreadable, hasOtherData };
}

/**
 * What an existing word may take from the incoming one: only what it lacks (a note, the title,
 * the moment in the film). Everything else, and the whole review schedule, stays as it is.
 * Returns undefined when nothing is missing.
 */
export function completeSaved(existing: SavedItem, incoming: SavedItem): SavedItem | undefined {
  const next: SavedItem = { ...existing };
  if (!existing.note && incoming.note) next.note = incoming.note;
  if (!existing.titleRef && incoming.titleRef) next.titleRef = incoming.titleRef;
  if (existing.timestampMs === undefined && incoming.timestampMs !== undefined)
    next.timestampMs = incoming.timestampMs;
  const changed =
    next.note !== existing.note ||
    next.titleRef !== existing.titleRef ||
    next.timestampMs !== existing.timestampMs;
  return changed ? next : undefined;
}

export interface MergePlan {
  toAdd: SavedItem[];
  toComplete: SavedItem[];
  /** Words already in the app, including those that get missing details completed. */
  alreadySaved: number;
}

/** Pure: the id is the identity (language + hash of word, line and title, as the app makes it). */
export function planMerge(
  existing: ReadonlyMap<string, SavedItem | undefined>,
  incoming: readonly SavedItem[],
): MergePlan {
  const plan: MergePlan = { toAdd: [], toComplete: [], alreadySaved: 0 };
  for (const item of incoming) {
    if (!existing.has(item.id)) {
      plan.toAdd.push(item);
      continue;
    }
    plan.alreadySaved += 1;
    // A stored row this version cannot read is left exactly as it is.
    const current = existing.get(item.id);
    const completed = current && completeSaved(current, item);
    if (completed) plan.toComplete.push(completed);
  }
  return plan;
}

export class TooManyWordsError extends Error {
  constructor() {
    super("Too many saved words");
    this.name = "TooManyWordsError";
  }
}

/** Present ids map to the validated row, or to undefined when the stored row is unreadable. */
async function existingById(db: LumiglotDb, incoming: readonly SavedItem[]) {
  const rows = await db.saved.bulkGet(incoming.map((item) => item.id));
  const map = new Map<string, SavedItem | undefined>();
  const raw = new Map<string, unknown>();
  rows.forEach((row, i) => {
    const id = incoming[i]?.id;
    if (row === undefined || id === undefined) return;
    map.set(id, savedItemSchema.safeParse(row).data);
    raw.set(id, row);
  });
  return { map, raw };
}

/** What would happen, without writing. */
export async function previewMerge(
  db: LumiglotDb,
  incoming: readonly SavedItem[],
): Promise<MergePlan> {
  return planMerge((await existingById(db, incoming)).map, incoming);
}

/** Writes the plan in one transaction (all or nothing) and returns what was really done. */
export async function mergeSaved(
  db: LumiglotDb,
  incoming: readonly SavedItem[],
  maxWords = MAX_IMPORT_WORDS,
): Promise<MergePlan> {
  return db.transaction("rw", db.saved, async () => {
    const { map, raw } = await existingById(db, incoming);
    const plan = planMerge(map, incoming);
    if ((await db.saved.count()) + plan.toAdd.length > maxWords) throw new TooManyWordsError();
    // Completed words keep any field this version does not know about.
    const completed = plan.toComplete.map((item) => ({ ...(raw.get(item.id) as object), ...item }));
    await db.saved.bulkPut([...plan.toAdd, ...completed] as SavedItem[]);
    return plan;
  });
}

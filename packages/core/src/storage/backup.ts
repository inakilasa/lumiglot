import { z } from "zod";
import { type LumiglotDb, TABLE_NAMES } from "./db";
import {
  analysisSchema,
  cardSchema,
  lexemeSchema,
  profileSchema,
  savedItemSchema,
  trackSchema,
} from "./schema";

export const BACKUP_FORMAT = "lumiglot-backup";
export const BACKUP_VERSION = 1;

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.number().int().nonnegative(),
  tables: z.object({
    profiles: z.array(profileSchema).max(100),
    lexemes: z.array(lexemeSchema).max(500_000),
    saved: z.array(savedItemSchema).max(100_000),
    cards: z.array(cardSchema).max(100_000),
    tracks: z.array(trackSchema).max(1_000),
    analyses: z.array(analysisSchema).max(10_000),
  }),
});

export type Backup = z.infer<typeof backupSchema>;

/** Everything the user has, as one JSON-serialisable object (backup and portability). */
export async function exportBackup(db: LumiglotDb, now: () => number): Promise<Backup> {
  return db.transaction("r", TABLE_NAMES, async () => ({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now(),
    tables: {
      profiles: await db.profiles.toArray(),
      lexemes: await db.lexemes.toArray(),
      saved: await db.saved.toArray(),
      cards: await db.cards.toArray(),
      tracks: await db.tracks.toArray(),
      analyses: await db.analyses.toArray(),
    },
  }));
}

/** Delete every record (the database itself stays). */
export async function wipe(db: LumiglotDb): Promise<void> {
  await db.transaction("rw", TABLE_NAMES, async () => {
    await Promise.all(TABLE_NAMES.map((name) => db.table(name).clear()));
  });
}

/**
 * Replace all data with an untrusted backup (e.g. a file the user picked). Validated with zod
 * first; on any error nothing is changed. Returns the number of records imported.
 */
export async function importBackup(db: LumiglotDb, input: unknown): Promise<number> {
  const backup = backupSchema.parse(input);
  await db.transaction("rw", TABLE_NAMES, async () => {
    await wipe(db);
    await Promise.all(TABLE_NAMES.map((name) => db.table(name).bulkPut(backup.tables[name])));
  });
  return TABLE_NAMES.reduce((total, name) => total + backup.tables[name].length, 0);
}

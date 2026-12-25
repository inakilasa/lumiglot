import { z } from "zod";
import { capStats, mergeStats, STATS_LIMIT, statsDaySchema } from "../stats/record";
import { type LumiglotDb, TABLE_NAMES, type TableName } from "./db";
import { HISTORY_LIMIT, historyEntrySchema } from "./history-schema";
import {
  analysisSchema,
  cardSchema,
  lexemeSchema,
  profileSchema,
  savedItemSchema,
  trackSchema,
} from "./schema";
import { listStats } from "./stats";

export const BACKUP_FORMAT = "lumiglot-backup";
export const BACKUP_VERSION = 1;
/** Apps must refuse bigger files before calling JSON.parse. */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_CUES = 300_000;

const tablesSchema = z.object({
  profiles: z.array(profileSchema).max(100),
  lexemes: z.array(lexemeSchema).max(200_000),
  saved: z.array(savedItemSchema).max(50_000),
  cards: z.array(cardSchema).max(50_000),
  tracks: z.array(trackSchema).max(200),
  analyses: z.array(analysisSchema).max(2_000),
  /** Absent in backups made before M7d-T2: they stay importable (no history). */
  history: z.array(historyEntrySchema).max(HISTORY_LIMIT).default([]),
  /** Absent in backups made before M9-T3. */
  stats: z.array(statsDaySchema).max(STATS_LIMIT).default([]),
});

type Tables = z.infer<typeof tablesSchema>;

function checkConsistency(tables: Tables, ctx: z.RefinementCtx): void {
  for (const name of TABLE_NAMES) {
    const ids = tables[name].map((row) => row.id);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: "custom", path: [name], message: "Duplicate ids" });
  }
  const cues = tables.tracks.reduce(
    (total, track) => total + track.cues.length + (track.native?.lines.length ?? 0),
    0,
  );
  if (cues > MAX_TOTAL_CUES)
    ctx.addIssue({ code: "custom", path: ["tracks"], message: "Too many cues" });
  const saved = new Set(tables.saved.map((s) => s.id));
  if (tables.cards.some((card) => !saved.has(card.id))) {
    ctx.addIssue({ code: "custom", path: ["cards"], message: "Card without saved item" });
  }
  const tracks = new Set(tables.tracks.map((t) => t.id));
  if (tables.analyses.some((a) => !tracks.has(a.trackId))) {
    ctx.addIssue({ code: "custom", path: ["analyses"], message: "Analysis without track" });
  }
}

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.number().int().nonnegative(),
  tables: tablesSchema.superRefine(checkConsistency),
});

export type Backup = z.infer<typeof backupSchema>;

// Compile-time guard: TABLE_NAMES and the backup tables must list the same keys.
const sameKeys: [TableName, keyof Tables] extends [keyof Tables, TableName] ? true : never = true;
void sameKeys;

/** Raised for unusable backups. Carries only paths and messages, never the offending values. */
export class BackupError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid backup: ${problems.slice(0, 5).join("; ")}`);
    this.name = "BackupError";
  }
}

/**
 * Everything the user has, as one JSON-serialisable object (backup and portability).
 * Rows are exported as stored; they were validated when written or imported.
 */
export async function exportBackup(db: LumiglotDb, now: () => number): Promise<Backup> {
  return db.transaction("r", TABLE_NAMES, async () => {
    const entries = await Promise.all(
      TABLE_NAMES.map(async (name) => [name, await db.table(name).toArray()]),
    );
    const tables = Object.fromEntries(entries) as Tables;
    tables.stats = capStats(tables.stats); // an export can always be imported again
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: now(),
      tables,
    };
  });
}

/** Clear every table; call inside a transaction that covers TABLE_NAMES. */
async function clearAll(db: LumiglotDb): Promise<void> {
  for (const name of TABLE_NAMES) await db.table(name).clear();
}

/** Delete every record (the database itself stays). */
export async function wipe(db: LumiglotDb): Promise<void> {
  await db.transaction("rw", TABLE_NAMES, () => clearAll(db));
}

export function parseBackup(input: unknown): Backup {
  const result = backupSchema.safeParse(input);
  if (result.success) return result.data;
  throw new BackupError(
    result.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
  );
}

/**
 * Replace all data with an untrusted backup (e.g. a file the user picked; check its size against
 * MAX_BACKUP_BYTES before parsing). Validated first, written in one transaction: on any error
 * nothing changes. Returns the number of records imported.
 */
export async function importBackup(db: LumiglotDb, input: unknown): Promise<number> {
  const backup = parseBackup(input);
  await db.transaction("rw", TABLE_NAMES, async () => {
    // Statistics are counters that only grow: merge, so an older file never lowers a day.
    const keptStats = await listStats(db);
    await clearAll(db);
    for (const name of TABLE_NAMES) {
      const rows =
        name === "stats" ? mergeStats(keptStats, backup.tables.stats) : backup.tables[name];
      await db.table(name).bulkPut(rows);
    }
  });
  return TABLE_NAMES.reduce((total, name) => total + backup.tables[name].length, 0);
}

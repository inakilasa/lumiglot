// Watch history (M7d-T2): one entry per film or series so the learner can resume without searching.
// Local only. Rows from the database and from backups are validated with this schema.
import { z } from "zod";
import type { LumiglotDb } from "./db";

const id = z.string().min(1).max(512);
const lang = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/);
const text = (max: number) => z.string().max(max);
const timestamp = z.number().int().nonnegative();

/** Oldest entries beyond this are dropped when a new one is saved. */
export const HISTORY_LIMIT = 200;
const MAX_POSITION_MS = 86_400_000;

/** The subtitle file chosen for the film, as much as "Change subtitles" needs to show "in use". */
const candidateSchema = z.object({
  providerId: text(64),
  id: text(512),
  lang,
  release: text(500),
  format: z.enum(["srt", "vtt"]),
  fps: z.number().min(0).max(1_000).optional(),
  downloads: z.number().int().min(0).max(1_000_000_000).optional(),
  rating: z.number().min(0).max(100).optional(),
  hearingImpaired: z.boolean().optional(),
});

const episodeSchema = z.object({
  season: z.number().int().min(0).max(10_000),
  number: z.number().int().min(0).max(100_000),
  title: text(300),
  runtimeMin: z.number().int().min(0).max(10_000).optional(),
});

export const historyEntrySchema = z.object({
  id,
  /** "file": an own subtitle file with no catalog title; `title` is its name. */
  kind: z.enum(["movie", "series", "file"]),
  providerId: text(64).optional(),
  catalogId: text(64).optional(),
  imdbId: text(32).optional(),
  title: text(300),
  year: z.number().int().min(0).max(3_000).optional(),
  runtimeMin: z.number().int().min(0).max(10_000).optional(),
  /** Seasons of a series, so the next episode is known without a request. */
  seasons: z
    .array(
      z.object({
        number: z.number().int().min(0).max(10_000),
        episodeCount: z.number().int().min(0).max(100_000),
      }),
    )
    .max(200)
    .optional(),
  /** The latest episode watched (series only). */
  episode: episodeSchema.optional(),
  /** Study language and the saved track (which carries its learner's-language line). */
  lang,
  trackId: id,
  candidate: candidateSchema.optional(),
  lastOpenedAt: timestamp,
  /** Last known film position; absent when it was never known. */
  positionMs: z.number().int().min(0).max(MAX_POSITION_MS).optional(),
});

export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export type HistoryInput = Omit<HistoryEntry, "id" | "lastOpenedAt">;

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
): Promise<HistoryEntry> {
  const entry = historyEntrySchema.parse({ ...input, id: historyId(input), lastOpenedAt: now });
  await db.transaction("rw", db.history, async () => {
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

/** Removes entries only. Saved subtitle tracks stay: they may be used by saved words and cards. */
export async function removeHistoryEntry(db: LumiglotDb, entryId: string): Promise<void> {
  await db.history.delete(entryId);
}

export async function clearHistory(db: LumiglotDb): Promise<void> {
  await db.history.clear();
}

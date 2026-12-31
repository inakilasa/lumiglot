// Watch history (M7d-T2): one entry per film or series so the learner can resume without searching.
// Local only. Rows from the database and from backups are validated with this schema.
import { z } from "zod";

const id = z.string().min(1).max(512);
const lang = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/);
const text = (max: number) => z.string().max(max);
const timestamp = z.number().int().nonnegative();

/** Oldest entries beyond this are dropped when a new one is saved. */
export const HISTORY_LIMIT = 200;
export const MAX_POSITION_MS = 86_400_000;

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

/** Poster path in the catalog's image service. */
export const posterSchema = z.string().regex(/^\/[\w-]{1,100}\.(?:jpg|png)$/);

export const historyEntrySchema = z.object({
  id,
  /** "file": an own subtitle file with no catalog title; `title` is its name. */
  kind: z.enum(["movie", "series", "file"]),
  providerId: text(64).optional(),
  catalogId: text(64).optional(),
  imdbId: text(32).optional(),
  title: text(300),
  /** To show it again without asking the catalog. */
  poster: posterSchema.optional().catch(undefined),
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

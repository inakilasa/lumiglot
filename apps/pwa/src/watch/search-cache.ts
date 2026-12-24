// Session cache of subtitle searches (M7d-T1): going back and forth never repeats a request.
// Memory only on purpose: a stale list on disk could point at withdrawn files, and the data is cheap to fetch again.
import type { RankedCandidate } from "@lumiglot/core";
import { z } from "zod";
import { createBoundedMap } from "./session-memory";

const MAX_ENTRIES = 24;
const MAX_CANDIDATES = 30;
const short = (max: number) => z.string().min(1).max(max);

const rankedSchema = z.array(
  z.object({
    candidate: z.object({
      providerId: short(64),
      id: short(256),
      lang: short(16),
      release: z.string().max(500),
      format: z.enum(["srt", "vtt"]),
      fps: z.number().finite().positive().optional(),
      downloads: z.number().finite().nonnegative().optional(),
      rating: z.number().finite().nonnegative().optional(),
      hearingImpaired: z.boolean().optional(),
    }),
    score: z.number().finite(),
  }),
);

export interface SearchCache {
  get(key: string): RankedCandidate[] | undefined;
  /** Stores only data that passes validation; returns whether it was stored. */
  set(key: string, value: readonly RankedCandidate[]): boolean;
  clear(): void;
}

export function createSearchCache(maxEntries = MAX_ENTRIES): SearchCache {
  const entries = createBoundedMap<RankedCandidate[]>(maxEntries);
  return {
    get: (key) => entries.get(key),
    set(key, value) {
      const parsed = rankedSchema.safeParse(value.slice(0, MAX_CANDIDATES));
      if (!parsed.success) return false;
      entries.set(key, parsed.data as RankedCandidate[]);
      return true;
    },
    clear: () => entries.clear(),
  };
}

export const searchCache = createSearchCache();

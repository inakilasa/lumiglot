// One small record per local day, study language and device. No event log, no titles.
import { z } from "zod";
import { isDayKey } from "./days";

/** Same device and day always land on the same row. */
export const statsId = (key: { day: string; lang: string; device: string }): string =>
  `${key.day}|${key.lang}|${key.device}`;

const MAX_COUNT = 100_000;
const count = z.number().int().min(0).max(MAX_COUNT);

export const statsDaySchema = z
  .object({
    /** `day|lang|device`: the same device and day always lands on the same row. */
    id: z.string().min(1).max(100),
    day: z.string().refine(isDayKey),
    lang: z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/),
    /** Random per install; only keeps two devices' rows apart. */
    device: z.string().regex(/^[a-z0-9]{4,32}$/),
    watchedSec: z.number().int().min(0).max(86_400),
    reviews: count,
    blindPassed: count,
    blindAsked: count,
    spoken: count,
  })
  .refine((row) => row.id === statsId(row), { message: "id does not match day, lang and device" });
export type StatsDay = z.infer<typeof statsDaySchema>;
export type StatsKey = Pick<StatsDay, "day" | "lang" | "device">;
export type StatsDelta = Partial<Omit<StatsDay, "id" | "day" | "lang" | "device">>;

/** Most rows a backup holds (about 18 years of one language on one device). Oldest days go first. */
export const STATS_LIMIT = 20_000;

const COUNTERS = ["watchedSec", "reviews", "blindPassed", "blindAsked", "spoken"] as const;

export function emptyDay(key: StatsKey): StatsDay {
  return {
    id: statsId(key),
    ...key,
    watchedSec: 0,
    reviews: 0,
    blindPassed: 0,
    blindAsked: 0,
    spoken: 0,
  };
}

/** Adds a (never negative) delta, clamped to what the schema allows. */
export function addDelta(row: StatsDay, delta: StatsDelta): StatsDay {
  const next = { ...row };
  for (const field of COUNTERS) {
    const add = Math.max(0, Math.floor(delta[field] ?? 0));
    const limit = field === "watchedSec" ? 86_400 : MAX_COUNT;
    next[field] = Math.min(limit, row[field] + (Number.isFinite(add) ? add : 0));
  }
  return next;
}

/**
 * Merge rule for imports: rows are keyed by day, language and device. The same key on both sides
 * is the same device's own counter (it only grows), so each field keeps the larger value and is
 * never added: importing the same file twice cannot double a day. Different devices keep their
 * own rows, and totals add them up, which is right because they are different viewings.
 */
export function mergeStats(local: readonly StatsDay[], incoming: readonly StatsDay[]): StatsDay[] {
  const merged = new Map(local.map((row) => [row.id, row]));
  for (const row of incoming) {
    const have = merged.get(row.id);
    if (have === undefined) {
      merged.set(row.id, row);
      continue;
    }
    const best = { ...have };
    for (const field of COUNTERS) best[field] = Math.max(have[field], row[field]);
    merged.set(row.id, best);
  }
  return capStats([...merged.values()]);
}

/** Keeps the newest days when there are more rows than a backup may hold. */
export function capStats(rows: StatsDay[], limit = STATS_LIMIT): StatsDay[] {
  if (rows.length <= limit) return rows;
  return [...rows].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)).slice(0, limit);
}

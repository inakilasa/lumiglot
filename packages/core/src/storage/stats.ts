// Statistics storage (M9-T3). The record shape and all the maths live in ../stats.
import {
  addDelta,
  emptyDay,
  type StatsDay,
  type StatsDelta,
  type StatsKey,
  statsDaySchema,
  statsId,
} from "../stats/record";
import type { LumiglotDb } from "./db";

/** Rows that fail validation are skipped (never thrown at the screen). */
export async function listStats(db: LumiglotDb): Promise<StatsDay[]> {
  const rows: unknown[] = await db.stats.toArray();
  return rows.flatMap((row) => {
    const parsed = statsDaySchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Adds to one day's record in one small transaction (the row is created on first use). */
export async function addStats(db: LumiglotDb, key: StatsKey, delta: StatsDelta): Promise<void> {
  const id = statsId(key);
  await db.transaction("rw", db.stats, async () => {
    const stored: unknown = await db.stats.get(id);
    const parsed = statsDaySchema.safeParse(stored);
    await db.stats.put(addDelta(parsed.success ? parsed.data : emptyDay(key), delta));
  });
}

/** Erases only the statistics: words, cards, history and everything else stay. */
export async function clearStats(db: LumiglotDb): Promise<void> {
  await db.stats.clear();
}

// Whether this device kept anything before (people with data start in advanced mode).
import type { LumiglotDb } from "@lumiglot/core";

export async function hasOtherData(db: LumiglotDb): Promise<boolean> {
  const counts = await Promise.all([
    db.saved.count(),
    db.history.count(),
    db.tracks.count(),
    db.stats.count(),
  ]);
  return counts.some((count) => count > 0);
}

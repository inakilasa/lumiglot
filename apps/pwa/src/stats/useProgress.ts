import { clearStats, latestLang, listStats, type ProgressSummary, summarize } from "@lumiglot/core";
import { useCallback, useEffect, useState } from "react";
import { studyDb } from "../data/db";
import { forgetDevice, localZone } from "./record";

/** Reads the numbers of the language studied last (`fallback` with none yet) from this device. `erase` clears only the statistics. */
export function useProgress(fallback: string) {
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const db = studyDb();
      const rows = await listStats(db);
      const lang = latestLang(rows, fallback);
      const savedAt: number[] = [];
      await db.saved
        .where("lang")
        .equals(lang)
        .each((item) => void savedAt.push(item.createdAt));
      setSummary(summarize(rows, savedAt, lang, Date.now(), localZone()));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [fallback]);
  useEffect(() => {
    void load();
  }, [load]);
  const erase = async () => {
    await clearStats(studyDb());
    forgetDevice();
    await load();
  };
  return { summary, failed, erase };
}

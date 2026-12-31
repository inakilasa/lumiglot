// The history list on screen (M7d-T2): reads it from the local database, removes with undo, clears.
import {
  clearHistory,
  type HistoryEntry,
  listHistory,
  removeHistoryEntry,
  restoreHistoryEntry,
} from "@lumiglot/core";
import { useCallback, useEffect, useState } from "react";
import { studyDb } from "../data/db";

export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [removed, setRemoved] = useState<HistoryEntry | null>(null);

  const reload = useCallback(async () => {
    try {
      setEntries(await listHistory(studyDb()));
    } catch {
      setEntries([]);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const remove = async (entry: HistoryEntry) => {
    await removeHistoryEntry(studyDb(), entry.id);
    setRemoved(entry);
    await reload();
  };
  const undo = async () => {
    if (!removed) return;
    await restoreHistoryEntry(studyDb(), removed);
    setRemoved(null);
    await reload();
  };
  const clear = async () => {
    await clearHistory(studyDb());
    setRemoved(null);
    await reload();
  };
  return { entries, reload, removed, remove, undo, clear };
}

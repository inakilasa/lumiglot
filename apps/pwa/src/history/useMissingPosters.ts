// Titles remembered before the catalog had posters get theirs once, from the catalog itself.
import { type HistoryEntry, savePoster } from "@lumiglot/core";
import { useEffect, useRef } from "react";
import { studyDb } from "../data/db";
import { hasCatalogKey, tmdbProvider } from "../settings/access";
import { loadDetails } from "../watch/flow";
import { selectionOf } from "./entry";

/** Asked once while the app is open, found or not. */
const asked = new Set<string>();

const lacksPoster = (entry: HistoryEntry) =>
  !entry.poster &&
  entry.kind !== "file" &&
  entry.providerId === tmdbProvider.id &&
  entry.catalogId !== undefined &&
  !asked.has(entry.id);

/** Saves the poster of one title; true when there is something new to show. */
async function findPoster(entry: HistoryEntry, locale: string): Promise<boolean> {
  asked.add(entry.id);
  try {
    const { poster } = await loadDetails(selectionOf(entry).details, locale);
    if (poster) await savePoster(studyDb(), entry.id, poster);
    return poster !== undefined;
  } catch {
    return false; // offline or refused: the title's colour stays
  }
}

/** Only for the titles in sight, and only with the learner's own catalog key. */
export function useMissingPosters(shown: HistoryEntry[], locale: string, onFound: () => void) {
  const latest = useRef(shown);
  latest.current = shown;
  const ids = shown.map((entry) => entry.id).join(" ");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ids` stands for the titles shown
  useEffect(() => {
    const fill = async () => {
      if (!navigator.onLine || !latest.current.some(lacksPoster) || !(await hasCatalogKey()))
        return;
      let found = false;
      // One after another: a long list never comes to the catalog as a burst.
      for (const entry of latest.current.filter(lacksPoster))
        found = (await findPoster(entry, locale)) || found;
      if (found) onFound();
    };
    void fill();
  }, [ids, locale, onFound]);
}

// "Next episode" of a remembered series (M7d-T2): the only history step that uses the network.
import type { HistoryEntry } from "@lumiglot/core";
import { useState } from "react";
import { loadEpisodes, type Selection } from "../watch/flow";
import { useTask } from "../watch/useTask";
import { nextEpisodeRef, selectionOf } from "./entry";

export function useNextEpisode(
  entry: HistoryEntry,
  locale: string,
  onNext: (selection: Selection, lang: string) => void,
) {
  const { busy, error, detail, run } = useTask();
  const [missing, setMissing] = useState(false);
  const goNext = async () => {
    const next = nextEpisodeRef(entry);
    if (!next || !entry.catalogId) return;
    setMissing(false);
    const episode = await run(async () => {
      const list = await loadEpisodes(entry.catalogId ?? "", next.season, locale);
      return list.find((e) => e.number === next.number) ?? null;
    });
    if (episode === null) setMissing(true);
    if (episode) onNext({ details: selectionOf(entry).details, episode }, entry.lang);
  };
  return { busy, error, detail, missing, goNext };
}

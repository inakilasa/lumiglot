// Navigation inside Ver (hub, title search, own file, player) and the three destinations.
import type { CatalogItem, HistoryEntry, StoredTrack } from "@lumiglot/core";
import { useCallback, useState } from "react";
import type { Selection } from "../watch/flow";
import type { WatchContext } from "../watch/useSubtitleSearch";
import type { Destination, Screen } from "./routes";
import type { useFilm } from "./useFilm";

type Film = ReturnType<typeof useFilm>;

export function useWatchRoutes(film: Film, setScreen: (screen: Screen) => void) {
  // A known title whose subtitles must be searched again (history, Jellyfin), or text to search.
  const [start, setStart] = useState<{ selection: Selection; lang: string; key: number } | null>(
    null,
  );
  const [prefill, setPrefill] = useState<{ text: string; key: number } | null>(null);
  // A poster picked on Watch: its page opens at once.
  const [pick, setPick] = useState<{ item: CatalogItem; key: number } | null>(null);
  // Back from the player to change the subtitles of the film being watched.
  const [changing, setChanging] = useState(false);
  const reset = () => {
    setStart(null);
    setPrefill(null);
    setPick(null);
    setChanging(false);
  };
  const startSearch = useCallback(
    (selection: Selection, lang: string) => {
      setStart({ selection, lang, key: Date.now() });
      setPrefill(null);
      setPick(null);
      setChanging(false);
      setScreen("find");
    },
    [setScreen],
  );
  const prefillSearch = useCallback(
    (text: string) => {
      setStart(null);
      setPrefill({ text, key: Date.now() });
      setPick(null);
      setChanging(false);
      setScreen("find");
    },
    [setScreen],
  );
  const openPlayer = (track: StoredTrack, how: WatchContext | null, positionMs?: number) => {
    film.open(track, how, {
      ...(positionMs === undefined ? {} : { positionMs }),
      changing,
    });
    setChanging(false);
    setScreen("player");
  };
  const prepare = (track: StoredTrack, how: WatchContext | null) => {
    openPlayer(track, how);
    setScreen("prepare");
  };
  const resume = async (entry: HistoryEntry, positionMs?: number) => {
    const next = await film.resume(entry, positionMs);
    if (next === null) setScreen("player");
    else if ("file" in next) setScreen("file");
    else startSearch(next.search, next.lang);
  };
  const openTitle = (item: CatalogItem) => {
    reset();
    setPick({ item, key: Date.now() });
    setScreen("find");
  };
  const changeSubtitles = () => {
    setChanging(true);
    // An own file or the example has no catalog title: choose another file.
    setScreen(film.context ? "find" : "file");
  };
  const go = (destination: Destination | Screen) => {
    reset();
    setScreen(destination);
  };
  return {
    start,
    prefill,
    pick,
    openTitle,
    changing,
    startSearch,
    prefillSearch,
    openPlayer,
    prepare,
    resume,
    changeSubtitles,
    go,
    setScreen,
  };
}

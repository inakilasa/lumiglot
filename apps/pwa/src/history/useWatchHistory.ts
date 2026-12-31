// Records what the player opens and, seldom, where the film was (M7d-T2). Local only.
import { historyId, recordWatch, type StoredTrack, savePosition } from "@lumiglot/core";
import { useCallback, useEffect, useRef } from "react";
import { studyDb } from "../data/db";
import type { PlayerClock } from "../player/useClock";
import type { WatchContext } from "../watch/search-state";
import { entryInput } from "./entry";

/** Slow on purpose: a position is written on pause, on leaving and at this interval, never per tick. */
export const POSITION_SAVE_MS = 30_000;

export function useWatchHistory(clock: PlayerClock) {
  const entryId = useRef<string | null>(null);
  const latest = useRef(clock);
  latest.current = clock;

  const savePositionNow = useCallback(() => {
    const id = entryId.current;
    const c = latest.current;
    if (!id || !c.known) return;
    void savePosition(studyDb(), id, c.now().timeMs).catch(() => undefined);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `known` flipping (a jump while paused) must save too
  useEffect(() => {
    if (!clock.running) {
      savePositionNow();
      return;
    }
    const timer = setInterval(savePositionNow, POSITION_SAVE_MS);
    return () => clearInterval(timer);
  }, [clock.running, clock.known, savePositionNow]);

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && savePositionNow();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", savePositionNow);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", savePositionNow);
    };
  }, [savePositionNow]);

  /** The player is opening `track`: keep the old film's position, then note the new one. */
  return (
    track: StoredTrack,
    context: WatchContext | null,
    positionMs?: number,
    keepPosition = false,
  ) => {
    savePositionNow();
    const input = entryInput(track, context, positionMs);
    entryId.current = historyId(input);
    void recordWatch(studyDb(), input, Date.now(), { keepPosition }).catch(() => undefined);
  };
}

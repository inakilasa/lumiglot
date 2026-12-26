// The open film: its track, how it was chosen, its clock, and opening/resuming it.
import type { HistoryEntry, StoredTrack } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import { offeredPosition, selectionOf } from "../history/entry";
import { loadResumable } from "../history/resume";
import { useWatchHistory } from "../history/useWatchHistory";
import { useClock } from "../player/useClock";
import type { Selection } from "../watch/flow";
import type { WatchContext } from "../watch/useSubtitleSearch";

export interface OpenOptions {
  /** A saved position being resumed. */
  positionMs?: number;
  /** Where to start; also covers "from the beginning" (0). */
  seekTo?: number;
  /** Start the clock at once (the built-in example has no film to sync with). */
  play?: boolean;
  /** Other subtitles for the film being watched: where it was stays on record. */
  changing?: boolean;
}

export function useFilm() {
  const [track, setTrack] = useState<StoredTrack | null>(null);
  // How the subtitles were chosen (null: an own file or the example), for "Change subtitles".
  const [context, setContext] = useState<WatchContext | null>(null);
  const clock = useClock(track?.id ?? null);
  const recordOpened = useWatchHistory(clock);
  const [startAt, setStartAt] = useState<{ trackId: string; ms: number; play: boolean } | null>(
    null,
  );
  useEffect(() => {
    if (!startAt || track?.id !== startAt.trackId) return;
    clock.seek(startAt.ms);
    if (startAt.play && !clock.running) clock.toggle();
    setStartAt(null);
  }, [startAt, track, clock.seek, clock.toggle, clock.running]);
  // The subtitles are held while the phone looks for the film again; linked screens hold too.
  const [held, setHeld] = useState(false);

  const open = (chosen: StoredTrack, how: WatchContext | null, options: OpenOptions = {}) => {
    const { positionMs, seekTo = positionMs, play = false, changing = false } = options;
    recordOpened(chosen, how, positionMs, changing);
    setStartAt(
      seekTo === undefined && !play ? null : { trackId: chosen.id, ms: seekTo ?? 0, play },
    );
    setTrack(chosen);
    setContext(how);
  };
  // A native line can land after the player opened; same film, same clock, richer track.
  const update = (next: StoredTrack) =>
    setTrack((current) => (current && current.id === next.id ? next : current));

  // One tap on a remembered title: no network. Returns what to search when the track is gone.
  const opening = useRef(false);
  const resume = async (
    entry: HistoryEntry,
    positionMs?: number,
  ): Promise<{ search: Selection; lang: string } | { file: true } | null> => {
    if (opening.current) return null; // a second tap while the first is still reading the track
    opening.current = true;
    try {
      const found = await loadResumable(entry);
      // "From the beginning" only means something when a position was on offer.
      const seekTo = positionMs ?? (offeredPosition(entry) === undefined ? undefined : 0);
      const own = entry.kind === "file";
      if (found) {
        open(found.track, own ? null : found.context, {
          ...(positionMs === undefined ? {} : { positionMs }),
          ...(seekTo === undefined ? {} : { seekTo }),
        });
        return null;
      }
      return own ? { file: true } : { search: selectionOf(entry), lang: entry.lang };
    } finally {
      opening.current = false;
    }
  };

  return { track, context, clock, held, setHeld, open, update, resume };
}

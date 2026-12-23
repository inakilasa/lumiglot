import {
  type ClockState,
  mediaTime,
  nudgeClock,
  pauseClock,
  STOPPED_CLOCK,
  seekClock,
  startClock,
  syncToLine,
} from "@lumiglot/core";
import { useCallback, useEffect, useRef, useState } from "react";

const TICK_MS = 200;
// Wall time, not performance.now(): the monotonic timer can pause while the phone is locked,
// but the film on the TV keeps playing.
const now = () => Date.now();

export type PlayerClock = ReturnType<typeof useClock>;

/**
 * React wrapper around the pure core clock. Lives in App (not the player screen) so switching
 * tabs never loses the sync; resets when `trackId` changes.
 */
export function useClock(trackId: string | null) {
  const [clock, setClock] = useState<ClockState>(STOPPED_CLOCK);
  const [, setTick] = useState(0);
  const current = useRef(clock);
  current.current = clock;

  // New track → fresh clock (state adjusted during render, React's pattern for derived resets).
  const [clockTrack, setClockTrack] = useState(trackId);
  if (clockTrack !== trackId) {
    setClockTrack(trackId);
    setClock(STOPPED_CLOCK);
  }

  useEffect(() => {
    if (!clock.running) return;
    const timer = setInterval(() => setTick((n) => n + 1), TICK_MS);
    return () => clearInterval(timer);
  }, [clock.running]);

  return {
    running: clock.running,
    /** The film position is known (it was started, synced or jumped to at least once). */
    known: clock.baseWallMs !== 0,
    timeMs: mediaTime(clock, now()),
    /** Exact film time now (not the last 200 ms tick), for "Identify again". */
    now: useCallback(
      () => ({ timeMs: mediaTime(current.current, now()), running: current.current.running }),
      [],
    ),
    toggle: useCallback(
      () => setClock((c) => (c.running ? pauseClock(c, now()) : startClock(c, now()))),
      [],
    ),
    nudge: useCallback((deltaMs: number) => setClock((c) => nudgeClock(c, deltaMs, now())), []),
    seek: useCallback((mediaMs: number) => setClock((c) => seekClock(c, mediaMs, now())), []),
    /** The sync engine's verdict: the film is at `mediaMs` and playing (or frozen on a pause). */
    follow: useCallback(
      (mediaMs: number, running: boolean) =>
        setClock((c) => {
          const at = seekClock(c, mediaMs, now());
          return running ? startClock(at, now()) : pauseClock(at, now());
        }),
      [],
    ),
    syncTo: useCallback(
      (lineStartMs: number) => setClock((c) => syncToLine(c, lineStartMs, now())),
      [],
    ),
  };
}

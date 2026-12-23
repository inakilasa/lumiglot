import type { Cue } from "@lumiglot/core";
import { useEffect, useMemo, useState } from "react";
import type { LinkService } from "./link-service";

export interface ScreenFeed {
  cues: Cue[] | null;
  native: ReadonlyMap<string, string>;
  /** The source could not give us the subtitles (too large, inconsistent). */
  rejected: boolean;
  /** Film time here (the source's, gliding), or null before any is known. */
  timeMs: number | null;
  held: boolean;
}

const TICK_MS = 200;
type Received = { track: string; cues: Cue[]; native: Map<string, string> };

/**
 * A subtitle screen's data: the subtitles (memory only, gone when leaving screen mode) and the
 * film time, read 5 times a second from the link device's own clock, which keeps going by
 * itself when the link or the phone is gone.
 */
export function useScreenFeed(service: LinkService | null, filmId: string | null): ScreenFeed {
  const [received, setReceived] = useState<Received | null>(null);
  const [rejected, setRejected] = useState<{ track: string | null }>({ track: null });
  const [live, setLive] = useState<{ timeMs: number | null; held: boolean }>({
    timeMs: null,
    held: false,
  });

  useEffect(() => {
    if (!service) return;
    const stop = service.startScreen((track, result) => {
      if (result.status === "rejected") return setRejected({ track });
      if (result.status !== "done") return;
      const native = new Map<string, string>();
      const cues = result.cues.map((cue, i) => {
        if (cue.n) native.set(`c${i}`, cue.n);
        return { id: `c${i}`, startMs: cue.s, endMs: cue.e, text: cue.text };
      });
      setRejected({ track: null });
      setReceived({ track, cues, native });
    });
    return () => {
      stop();
      setReceived(null);
    };
  }, [service]);

  useEffect(() => {
    const read = () => {
      const device = service?.device;
      const timeMs = device?.filmTime() ?? null;
      const held = device?.held ?? false;
      setLive((was) => (was.timeMs === timeMs && was.held === held ? was : { timeMs, held }));
    };
    read();
    const timer = setInterval(read, TICK_MS);
    return () => clearInterval(timer);
  }, [service]);

  // Subtitles of the film that was open before are never shown against the new film's clock.
  const current = received !== null && received.track === filmId ? received : null;
  const none = useMemo(() => new Map<string, string>(), []);
  return {
    cues: current?.cues ?? null,
    native: current?.native ?? none,
    rejected: rejected.track === filmId,
    timeMs: live.timeMs,
    held: live.held,
  };
}

// Asks the server once a second what is playing, and keeps the film's time running in between.
import { useCallback, useEffect, useRef, useState } from "react";
import { type Screen, screensSchema } from "../shared/schemas";
import { type Server, ServerError } from "../shared/server";

const POLL_MS = 1_000;
const HIDDEN_POLL_MS = 10_000;
/** After an order the TV needs a moment: until then its old state would undo what the finger did. */
const SETTLE_MS = 2_500;

interface Anchor {
  positionMs: number;
  at: number;
  paused: boolean;
}

export interface Playing {
  screen: Screen;
  paused: boolean;
  /** The film's time at this moment. */
  now: () => number;
  /** Shows an order's result at once, before the TV confirms it. */
  expect: (change: { positionMs?: number; paused?: boolean }) => void;
}

export interface Screens {
  status: "loading" | "ready" | "offline" | "signedOut";
  screens: Screen[];
  /** Clock of one screen. */
  playing: (id: string) => Playing | null;
}

const read = ({ positionMs, at, paused }: Anchor) =>
  paused ? positionMs : positionMs + performance.now() - at;

export function useScreens(server: Server): Screens {
  const [status, setStatus] = useState<Screens["status"]>("loading");
  const [screens, setScreens] = useState<Screen[]>([]);
  const anchors = useRef(new Map<string, Anchor>());
  const settleUntil = useRef(0);

  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const poll = async () => {
      window.clearTimeout(timer);
      const sent = performance.now();
      try {
        const next = await server.get("Lumiglot/Screens", screensSchema);
        if (stopped) return;
        const received = performance.now();
        if (received >= settleUntil.current) {
          anchors.current = new Map(
            next.map((screen) => [
              screen.id,
              { positionMs: screen.positionMs, at: (sent + received) / 2, paused: screen.paused },
            ]),
          );
        }
        setScreens(next);
        setStatus("ready");
      } catch (error) {
        if (stopped) return;
        const refused = error instanceof ServerError && error.status === 401;
        setStatus(refused ? "signedOut" : "offline");
        if (refused) return;
      }
      if (!stopped) timer = window.setTimeout(poll, document.hidden ? HIDDEN_POLL_MS : POLL_MS);
    };
    const onVisible = () => {
      if (!document.hidden) void poll();
    };
    void poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [server]);

  const playing = useCallback(
    (id: string): Playing | null => {
      const screen = screens.find((candidate) => candidate.id === id);
      const anchor = anchors.current.get(id);
      if (!screen || !anchor) return null;
      const now = () => read(anchors.current.get(id) ?? anchor);
      return {
        screen,
        paused: anchor.paused,
        now,
        expect: ({ positionMs = now(), paused = anchor.paused }) => {
          settleUntil.current = performance.now() + SETTLE_MS;
          anchors.current.set(id, { positionMs, paused, at: performance.now() });
          setScreens((current) => [...current]);
        },
      };
    },
    [screens],
  );
  return { status, screens, playing };
}

// The phone follows a Jellyfin session (ADR-0017 §5): the poll loop feeds the player's own clock,
// and the player's manual corrections become an offset on top of the server's time.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PlayerClock } from "../player/useClock";
import type { Connection } from "./connection";
import { filmTimeAt, needsCorrection } from "./film-time";
import { type CommandKind, commandCaps, FollowLoop, type FollowView } from "./follow-loop";
import { apiFor, dropRevokedConnection } from "./jellyfin-state";

const MAX_OFFSET_MS = 10 * 60_000;
const NO_CAPS = { play: false, pause: false, seek: false };
const isVisible = () => document.visibilityState === "visible";

function useFollowLoop(connection: Connection | null | undefined, sessionId: string | null) {
  const [view, setView] = useState<FollowView | null>(null);
  const loopRef = useRef<FollowLoop | null>(null);
  useEffect(() => {
    setView(null);
    if (!connection || !sessionId) return;
    let loop: FollowLoop | null = null;
    let cancelled = false;
    void apiFor(connection.base, connection.deviceId, connection.token).then(
      (api) => {
        if (cancelled) return;
        loop = new FollowLoop(api, connection.userId, sessionId, {
          now: Date.now,
          visible: isVisible,
          onChange: setView,
        });
        loopRef.current = loop;
        loop.start();
      },
      () =>
        setView({
          status: "trouble",
          session: null,
          anchor: null,
          refused: [],
          notice: null,
          pending: null,
        }),
    );
    const onVisible = () => {
      if (isVisible()) loop?.wake();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      loop?.stop();
      loopRef.current = null;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [connection, sessionId]);
  useEffect(() => {
    if (view?.status === "signed-out") void dropRevokedConnection();
  }, [view?.status]);
  return { view, loopRef };
}

export function useJellyfinSource(
  connection: Connection | null | undefined,
  sessionId: string | null,
  clock: PlayerClock,
  trackId: string | null,
) {
  const { view, loopRef } = useFollowLoop(connection, sessionId);
  const offset = useRef(0);
  const anchor = view?.anchor ?? null;
  const { follow, now } = clock;
  // Reset the learner's offset for a new film or session.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only these changes reset it
  useEffect(() => {
    offset.current = 0;
  }, [sessionId, anchor?.itemId]);
  useEffect(() => {
    if (!anchor || trackId === null) return;
    const target = Math.max(0, filmTimeAt(anchor, Date.now()) + offset.current);
    const current = now();
    if (needsCorrection(current.timeMs, target, current.running, !anchor.paused)) {
      follow(target, !anchor.paused);
    }
  }, [anchor, trackId, follow, now]);

  const command = useCallback(
    (kind: CommandKind, positionMs?: number) => {
      void loopRef.current?.command(
        kind,
        positionMs === undefined ? undefined : positionMs - offset.current,
      );
    },
    [loopRef],
  );
  const shift = useCallback((deltaMs: number) => {
    offset.current = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, offset.current + deltaMs));
  }, []);
  const following = Boolean(sessionId && view);
  const playerClock = useMemo<PlayerClock>(() => {
    if (!following) return clock;
    return {
      ...clock,
      nudge: (deltaMs) => {
        shift(deltaMs);
        clock.nudge(deltaMs);
      },
      syncTo: (lineStartMs) => {
        shift(lineStartMs - clock.now().timeMs);
        clock.syncTo(lineStartMs);
      },
      seek: (mediaMs) => {
        shift(mediaMs - clock.now().timeMs);
        clock.seek(mediaMs);
      },
      toggle: () => command(clock.running ? "pause" : "play"),
    };
  }, [following, clock, shift, command]);

  const live = view && view.status === "following" ? commandCaps(view) : NO_CAPS;
  // Stable object: the link source re-sends its anchor only when the capabilities change.
  const caps = useMemo(
    () => ({ play: live.play, pause: live.pause, seek: live.seek }),
    [live.play, live.pause, live.seek],
  );
  const wake = useCallback(() => loopRef.current?.wake(), [loopRef]);
  return { view, playerClock, caps, command, wake };
}
export type JellyfinSource = ReturnType<typeof useJellyfinSource>;

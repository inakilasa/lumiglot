// The phone follows a Jellyfin session (ADR-0017 §5): the poll loop feeds the player's own clock,
// and the player's manual corrections become an offset on top of the server's time.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PlayerClock } from "../player/useClock";
import type { Connection } from "./connection";
import { type Anchor, filmTimeAt, needsCorrection } from "./film-time";
import { type CommandKind, commandCaps, FollowLoop, type FollowView } from "./follow-loop";
import { apiFor, dropRevokedConnection } from "./jellyfin-state";
import type { ScreenMode } from "./protocol";

const MAX_OFFSET_MS = 10 * 60_000;
const NO_CAPS = { play: false, pause: false, seek: false };
const isVisible = () => document.visibilityState === "visible";

const SIGNED_OUT: FollowView = {
  status: "signed-out",
  session: null,
  anchor: null,
  refused: [],
  notice: null,
  pending: null,
};
const TROUBLE: FollowView = { ...SIGNED_OUT, status: "trouble" };

function useFollowLoop(
  connection: Connection | null | undefined,
  sessionId: string | null,
  mode: ScreenMode | null,
) {
  const [view, setView] = useState<FollowView | null>(null);
  // Bumped by "Look again" when no loop could be made (the bridge did not load).
  const [attempt, setAttempt] = useState(0);
  const loopRef = useRef<FollowLoop | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` only restarts the loop
  useEffect(() => {
    // Signed out (token revoked, or disconnected) while following: say so, do not vanish.
    setView(connection === null && sessionId ? SIGNED_OUT : null);
    if (!connection || !sessionId) return;
    let loop: FollowLoop | null = null;
    let cancelled = false;
    void apiFor(connection.base, connection.deviceId, connection.token).then(
      (api) => {
        if (cancelled) return;
        loop = new FollowLoop(api, connection.userId, sessionId, {
          now: Date.now,
          visible: isVisible,
          onChange: (next) => {
            setView(next);
            // Bound to this loop's own connection: a newer one is never dropped by mistake.
            if (next.status === "signed-out") void dropRevokedConnection(connection);
          },
        });
        loopRef.current = loop;
        loop.setMode(modeRef.current);
        loop.start();
      },
      () => {
        if (!cancelled) setView(TROUBLE);
      },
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
  }, [connection, sessionId, attempt]);
  useEffect(() => loopRef.current?.setMode(mode), [mode]);
  const wake = useCallback(() => {
    if (loopRef.current) loopRef.current.wake();
    else setAttempt((n) => n + 1);
  }, []);
  return { view, loopRef, wake };
}

/** Keeps the player's clock on the server's time plus the learner's own offset. */
function useClockFollower(
  clock: PlayerClock,
  anchor: Anchor | null,
  resetKey: string,
  trackId: string | null,
) {
  const offset = useRef(0);
  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;
  const { follow, now } = clock;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new film or session resets it
  useEffect(() => {
    offset.current = 0;
  }, [resetKey]);
  const apply = useCallback(
    (always: boolean) => {
      const at = anchorRef.current;
      if (!at) return;
      const target = Math.max(0, filmTimeAt(at, Date.now()) + offset.current);
      const current = now();
      if (always || needsCorrection(current.timeMs, target, current.running, !at.paused)) {
        follow(target, !at.paused);
      }
    },
    [follow, now],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new anchor or an opened film re-applies
  useEffect(() => {
    if (trackId !== null) apply(false);
  }, [anchor, trackId, apply]);
  /** A manual correction (nudge, sync to a line, jump) becomes the offset, then is applied. */
  const shift = useCallback(
    (deltaMs: number) => {
      offset.current = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, offset.current + deltaMs));
      apply(true);
    },
    [apply],
  );
  return { offset, shift };
}

export function useJellyfinSource(
  connection: Connection | null | undefined,
  sessionId: string | null,
  clock: PlayerClock,
  trackId: string | null,
  mode: ScreenMode | null,
) {
  const { view, loopRef, wake } = useFollowLoop(connection, sessionId, mode);
  const anchor = view?.status === "following" ? view.anchor : null;
  const { offset, shift } = useClockFollower(
    clock,
    anchor,
    `${sessionId}|${anchor?.itemId}`,
    trackId,
  );
  const status = view?.status;
  const { follow, now } = clock;
  // Nothing plays any more: the subtitles stop where they are.
  useEffect(() => {
    if (status === "ended" && now().running) follow(now().timeMs, false);
  }, [status, follow, now]);

  const command = useCallback(
    (kind: CommandKind, positionMs?: number) => {
      const at = positionMs === undefined ? undefined : positionMs - offset.current;
      void loopRef.current?.command(kind, at);
    },
    [loopRef, offset],
  );
  const live = view && view.status === "following" ? commandCaps(view) : NO_CAPS;
  // Stable object: the link source re-sends its anchor only when the capabilities change.
  const caps = useMemo(
    () => ({ play: live.play, pause: live.pause, seek: live.seek }),
    [live.play, live.pause, live.seek],
  );
  const following = Boolean(sessionId && view);
  const playerClock = useMemo<PlayerClock>(() => {
    if (!following) return clock;
    const toggle = () => {
      const kind = clock.running ? "pause" : "play";
      // A TV that takes no commands (or nothing plays): the button still works on the phone.
      if (caps[kind]) command(kind);
      else clock.toggle();
    };
    return {
      ...clock,
      nudge: shift,
      syncTo: (lineStartMs) => shift(lineStartMs - clock.now().timeMs),
      seek: (mediaMs) => shift(mediaMs - clock.now().timeMs),
      toggle,
    };
  }, [following, clock, shift, command, caps]);
  return { view, playerClock, caps, command, wake };
}
export type JellyfinSource = ReturnType<typeof useJellyfinSource>;

import { SyncDiagnostics } from "@lumiglot/sync";
import { useCallback, useState } from "react";
import type { Rejection } from "./mic-session";
import { type MicSessionOptions, useMicSession } from "./useMicSession";

export type { ListenNote, ListenPhase } from "./mic-session";

interface Options extends MicSessionOptions {
  /** Film time on the player's clock right now, and whether it runs. */
  clockNow: () => { timeMs: number; running: boolean };
}

/**
 * Starts/stops the sync session on this phone's microphone (opened only after the user taps
 * start, released on stop, unmount, or when the page is hidden, i.e. the phone locks).
 * `identifyAgain` rejects the current position (M7b-T5): the clock stops at once and a fresh
 * session searches the whole film; only its lock restarts the clock. A manual sync during
 * that search wins.
 */
export function useListening(options: Options) {
  const session = useMicSession(options);
  const { phase, retry, launch, replace } = session;
  /** On-device diagnostics of the latest sessions (kept after they stop, for the report). */
  const [diagnostics, setDiagnostics] = useState<SyncDiagnostics | null>(null);

  const start = useCallback(() => {
    if (session.running() || document.visibilityState === "hidden") return;
    // Kept across sessions: the report must still show an earlier wrong lock.
    const diag = diagnostics ?? new SyncDiagnostics();
    setDiagnostics(diag);
    launch({ diag, probe: diagnostics ? diag.startSession() : diag.probe });
  }, [diagnostics, launch, session.running]);

  /** Rejects the position now on the clock (or retries a failed search of an earlier one). */
  const identifyAgain = useCallback(() => {
    if (document.visibilityState === "hidden" || !diagnostics) return;
    const clock = options.clockNow();
    const fresh = session.running() || !retry;
    const rejection: Rejection = fresh
      ? { mediaTimeMs: clock.timeMs, atWallMs: Date.now(), playing: clock.running }
      : (retry as Rejection);
    options.onClock(clock.timeMs, false); // subtitles on hold at once
    replace();
    if (fresh) diagnostics.reject(rejection.mediaTimeMs);
    launch({ diag: diagnostics, probe: diagnostics.startSession(), rejection });
  }, [diagnostics, retry, launch, replace, session.running, options]);

  /** A manual sync wins over a search (M7b-T5): the report notes it. */
  const manualSync = useCallback(() => {
    if (session.yieldToManual()) diagnostics?.manualSync();
  }, [diagnostics, session.yieldToManual]);

  const { note, asrFailed, stop } = session;
  const canIdentify = phase === "following" || phase === "film-paused" || retry !== null;
  return {
    phase,
    note,
    asrFailed,
    diagnostics,
    start,
    stop,
    identifyAgain,
    manualSync,
    canIdentify,
  };
}

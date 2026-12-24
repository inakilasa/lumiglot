import {
  newPairingCode,
  type PairingState,
  type RendezvousSession,
  rendezvousRoomId,
} from "@lumiglot/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { type CodeOutcome, newCodeSession, retire } from "./code-sessions";
import type { CodeRole } from "./pairing-flow";

export type { CodeOutcome } from "./code-sessions";

/**
 * One code pairing at a time (M7c-T4b). The room secret never enters React state: the shower
 * asks for it only when both users said yes, the enterer gets it in `onDone` and hands it
 * straight to `pairWith`.
 */
export function useCodePairing(role: CodeRole, onFinished: (outcome: CodeOutcome) => void) {
  const [code, setCode] = useState<string | null>(null);
  const [state, setState] = useState<PairingState | null>(null);
  const session = useRef<RendezvousSession | null>(null);
  /** Bumped by every start/stop: late work of an older session is ignored. */
  const generation = useRef(0);
  const finished = useRef(onFinished);
  finished.current = onFinished;

  const stop = useCallback(() => {
    generation.current++;
    if (session.current) retire(session.current);
    session.current = null;
  }, []);

  const start = useCallback(
    async (typed?: string) => {
      stop();
      const mine = generation.current;
      const current = role === "show" ? newPairingCode() : (typed ?? "");
      setCode(current);
      setState(null);
      const room = await rendezvousRoomId(current);
      if (mine !== generation.current) return; // restarted, left or unmounted meanwhile
      const onChange = (next: PairingState) => mine === generation.current && setState(next);
      const done = (outcome: Promise<CodeOutcome>) =>
        void outcome.catch((): CodeOutcome => "failed").then((o) => finished.current(o));
      session.current = newCodeSession(role, room, onChange, done);
      session.current.start();
    },
    [role, stop],
  );

  const now = useTicker(session);
  useEffect(() => {
    if (role === "show") void start();
    return stop;
  }, [role, start, stop]);

  const reset = () => {
    stop();
    setCode(null);
    setState(null);
  };
  return {
    code,
    state,
    now,
    start: (typed?: string) => void start(typed),
    /** Back to typing a code (the enterer's "try again"). */
    reset,
    yes: () => session.current?.yes(),
    no: () => session.current?.no(),
    cancel: () => session.current?.cancel(),
  };
}

/** Ticks the running session once a second and returns the time for the countdown. */
function useTicker(session: { current: RendezvousSession | null }): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => {
      session.current?.tick();
      setNow(Date.now());
    }, 1_000);
    return () => clearInterval(id);
  }, [session]);
  return now;
}

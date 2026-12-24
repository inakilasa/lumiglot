import {
  EntererSession,
  newPairingCode,
  newRoomSecret,
  type PairingDeps,
  type PairingState,
  parseRoomSecret,
  type RendezvousSession,
  rendezvousRoomId,
  roomSecretText,
  ShowerSession,
  webEphemeral,
  webRandom,
} from "@lumiglot/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { pairingTransport, pairWith } from "./link-boot";
import { currentLinkService } from "./link-runtime";
import type { CodeRole } from "./pairing-flow";

/** How a finished code pairing ended for the screen's notice. */
export type CodeOutcome = "linked" | "already" | "failed";

/**
 * One code pairing at a time (M7c-T4b). The room secret never enters React state: the shower
 * asks for it only when both users said yes, the enterer gets it in `onDone` and hands it
 * straight to `pairWith`.
 */
export function useCodePairing(role: CodeRole, onFinished: (outcome: CodeOutcome) => void) {
  const [code, setCode] = useState<string | null>(null);
  const [state, setState] = useState<PairingState | null>(null);
  const [now, setNow] = useState(Date.now);
  const session = useRef<RendezvousSession | null>(null);
  /** Bumped by every start/stop: a start still deriving its room after that gives up. */
  const generation = useRef(0);
  const finished = useRef(onFinished);
  finished.current = onFinished;

  const stop = useCallback(() => {
    generation.current++;
    session.current?.dispose();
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
      const deps: PairingDeps = {
        transport: pairingTransport(),
        now: Date.now,
        ephemeral: webEphemeral,
        random: webRandom,
        onChange: setState,
      };
      const done = (outcome: Promise<CodeOutcome>) =>
        void outcome.catch((): CodeOutcome => "failed").then((o) => finished.current(o));
      const next =
        role === "show"
          ? showing(room, deps, done)
          : new EntererSession(room, { ...deps, onDone: (bytes) => done(adopt(bytes)) });
      session.current = next;
      next.start();
    },
    [role, stop],
  );

  useEffect(() => {
    if (role === "show") void start();
    const id = setInterval(() => {
      session.current?.tick();
      setNow(Date.now());
    }, 1_000);
    return () => {
      clearInterval(id);
      stop();
    };
  }, [role, start, stop]);

  return {
    code,
    state,
    now,
    start: (typed?: string) => void start(typed),
    /** Back to typing a code (the enterer's "try again"). */
    reset: () => {
      stop();
      setCode(null);
      setState(null);
    },
    yes: () => session.current?.yes(),
    no: () => session.current?.no(),
    cancel: () => session.current?.cancel(),
  };
}

/** The shower hands over this device's room secret, or a new one if it is not linked yet. */
function showing(
  room: string,
  deps: PairingDeps,
  done: (outcome: Promise<CodeOutcome>) => void,
): ShowerSession {
  let fresh: string | null = null;
  return new ShowerSession(room, {
    ...deps,
    roomSecret: () => {
      const existing = currentLinkService()?.secret;
      const text = existing ?? newRoomSecret();
      if (!existing) fresh = text;
      const bytes = parseRoomSecret(text);
      if (!bytes) throw new Error("bad room secret");
      return bytes;
    },
    onDone: () => {
      const secret = fresh;
      fresh = null;
      const outcome = secret ? pairWith(secret).then((s) => (s ? "linked" : "failed")) : null;
      done(outcome ?? Promise.resolve<CodeOutcome>("linked"));
    },
  });
}

/** The enterer joins the room it was given (or says it already is in it). */
async function adopt(bytes: Uint8Array): Promise<CodeOutcome> {
  const secret = roomSecretText(bytes);
  if (currentLinkService()?.secret === secret) return "already";
  return (await pairWith(secret)) ? "linked" : "failed";
}

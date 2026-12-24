import {
  EntererSession,
  newRoomSecret,
  PAIRING_TIMES,
  type PairingDeps,
  type PairingState,
  parseRoomSecret,
  type RendezvousSession,
  roomSecretText,
  ShowerSession,
  webEphemeral,
  webRandom,
} from "@lumiglot/link";
import { pairingTransport, pairWith } from "./link-boot";
import { currentLinkService } from "./link-runtime";
import type { CodeRole } from "./pairing-flow";

/** How a finished code pairing ended for the screen's notice. */
export type CodeOutcome = "linked" | "already" | "failed";

/** A new session for `room`; `done` gets the outcome once the secret was handed over. */
export function newCodeSession(
  role: CodeRole,
  room: string,
  onChange: (state: PairingState) => void,
  done: (outcome: Promise<CodeOutcome>) => void,
): RendezvousSession {
  const deps: PairingDeps = {
    transport: pairingTransport(),
    now: Date.now,
    ephemeral: webEphemeral,
    random: webRandom,
    onChange,
  };
  return role === "show"
    ? showing(room, deps, done)
    : new EntererSession(room, { ...deps, onDone: (bytes) => done(adopt(bytes)) });
}

/**
 * A session that succeeded stays a little after its screen closed: the enterer repeats "done"
 * in case the first one was lost (the relay keeps nothing). Anything else is closed now.
 */
export function retire(session: RendezvousSession): void {
  if (session.current.phase !== "done") {
    session.dispose();
    return;
  }
  const id = setInterval(() => session.tick(), 1_000);
  setTimeout(() => {
    clearInterval(id);
    session.dispose();
  }, PAIRING_TIMES.lingerMs + 1_500);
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

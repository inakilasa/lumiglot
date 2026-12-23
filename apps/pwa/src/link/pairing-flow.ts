import type { PairLinkError, PairLinkParse } from "./pair-link";

/**
 * What the linked-devices screen shows, as a pure state machine (M7c-T4). The link itself
 * (connected or not) lives in the link service; this only covers how a pairing is made.
 * Nothing here touches the camera: `scan` only means the user tapped "Scan".
 */
export type CameraProblem = "denied" | "missing" | "unsupported";

export type PairingView =
  | { kind: "idle" }
  | { kind: "showing" }
  /** Short code (M7c-T4b): this device shows a code, or the user types the other's code. */
  | { kind: "code"; role: CodeRole }
  | { kind: "scanning"; error: PairLinkError | null }
  | { kind: "camera"; problem: CameraProblem }
  | { kind: "pasting"; error: PairLinkError | null }
  | { kind: "confirm"; secret: string; replaces: boolean; from: PairSource }
  | { kind: "already" }
  | { kind: "opened-bad"; error: PairLinkError };

export type CodeRole = "show" | "enter";

/** Where a link came from: the scanner, the paste box, or the address the app was opened with. */
export type PairSource = "scan" | "paste" | "opened";

export type PairingEvent =
  | { type: "show" }
  | { type: "scan" }
  | { type: "paste" }
  | { type: "code"; role: CodeRole }
  | { type: "cancel" }
  | { type: "camera-failed"; problem: CameraProblem }
  | { type: "parsed"; from: PairSource; result: PairLinkParse }
  | { type: "confirmed" };

export interface PairingContext {
  /** The secret this device is linked with now, if any. */
  currentSecret: string | null;
}

export type PairingEffect = { pair: string } | null;

export const IDLE: PairingView = { kind: "idle" };

export function pairingStep(
  view: PairingView,
  event: PairingEvent,
  context: PairingContext,
): { view: PairingView; effect: PairingEffect } {
  const to = (next: PairingView) => ({ view: next, effect: null });
  switch (event.type) {
    case "show":
      return to({ kind: "showing" });
    case "scan":
      return to({ kind: "scanning", error: null });
    case "paste":
      return to({ kind: "pasting", error: null });
    case "code":
      return to({ kind: "code", role: event.role });
    case "cancel":
      return to(IDLE);
    case "camera-failed":
      return view.kind === "scanning" ? to({ kind: "camera", problem: event.problem }) : to(view);
    case "parsed":
      return to(onParsed(view, event.from, event.result, context));
    case "confirmed":
      return view.kind === "confirm" ? { view: IDLE, effect: { pair: view.secret } } : to(view);
    default:
      return to(view);
  }
}

function onParsed(
  view: PairingView,
  from: PairSource,
  result: PairLinkParse,
  { currentSecret }: PairingContext,
): PairingView {
  // A late scan result after the user left the scanner changes nothing.
  if (from === "scan" && view.kind !== "scanning") return view;
  if (from === "paste" && view.kind !== "pasting") return view;
  if (!result.ok) {
    if (from === "scan") return { kind: "scanning", error: result.error };
    if (from === "paste") return { kind: "pasting", error: result.error };
    return { kind: "opened-bad", error: result.error };
  }
  if (result.secret === currentSecret) return { kind: "already" };
  return { kind: "confirm", secret: result.secret, replaces: currentSecret !== null, from };
}

/** Maps a `getUserMedia` failure to what the user can do about it. */
export function cameraProblemOf(error: unknown): CameraProblem {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "NotReadableError") {
    return "missing";
  }
  return name === "TypeError" ? "unsupported" : "missing";
}

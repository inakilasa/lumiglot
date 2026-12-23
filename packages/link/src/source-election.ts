import { SOURCE_SILENT_MS } from "./limits.js";

/**
 * Who owns film time in a room. Exactly one source at a time, decided the same way on every
 * device without a coordinator:
 * - A device becomes source by claiming `term = highest term it has seen + 1`.
 * - The highest term wins; on equal terms the smaller device id wins (deterministic tie-break).
 * - A source that sees a better claim steps down (it keeps its own time locally, but stops
 *   publishing and follows the winner).
 * - When the source releases or goes silent, nobody is promoted automatically: followers go
 *   on from their own clock until a device that knows the film time (a player, or a phone that
 *   listens) claims again. A screen never claims on its own.
 */
export interface SourceClaim {
  deviceId: string;
  term: number;
}

export type SourceStatus =
  | { kind: "none"; term: number }
  | { kind: "self"; term: number }
  | { kind: "peer"; claim: SourceClaim; lastHeard: number }
  | { kind: "lost"; claim: SourceClaim; since: number };

export function beats(a: SourceClaim, b: SourceClaim): boolean {
  return a.term !== b.term ? a.term > b.term : a.deviceId < b.deviceId;
}

export class SourceElection {
  readonly #self: string;
  #status: SourceStatus = { kind: "none", term: 0 };
  #highestTerm = 0;

  constructor(selfDeviceId: string) {
    this.#self = selfDeviceId;
  }

  get status(): SourceStatus {
    return this.#status;
  }

  get isSelf(): boolean {
    return this.#status.kind === "self";
  }

  /** Term of the current source (or of the last one), used to tag anchors and commands. */
  get term(): number {
    const s = this.#status;
    return s.kind === "none" || s.kind === "self" ? s.term : s.claim.term;
  }

  /** Local user asked this device to be the source. Returns the claim to broadcast. */
  claim(): SourceClaim {
    this.#highestTerm += 1;
    this.#status = { kind: "self", term: this.#highestTerm };
    return { deviceId: this.#self, term: this.#highestTerm };
  }

  /**
   * A claim (or an anchor, which carries its term) was heard. Returns true when this device
   * just lost the source role to it.
   */
  heard(claim: SourceClaim, now: number): boolean {
    this.#highestTerm = Math.max(this.#highestTerm, claim.term);
    const current = this.#current();
    if (current && current.deviceId === claim.deviceId && current.term === claim.term) {
      if (this.#status.kind === "peer" || this.#status.kind === "lost") {
        this.#status = { kind: "peer", claim, lastHeard: now };
      }
      return false;
    }
    // A lost source no longer blocks anyone: a device that joined later may not know its term.
    if (current && this.#status.kind !== "lost" && !beats(claim, current)) return false;
    const wasSelf = this.isSelf;
    this.#status = { kind: "peer", claim, lastHeard: now };
    return wasSelf;
  }

  /** The source said goodbye (only its own current term counts). */
  released(claim: SourceClaim, now: number): void {
    const s = this.#status;
    if (s.kind === "peer" && s.claim.deviceId === claim.deviceId && s.claim.term === claim.term) {
      this.#status = { kind: "lost", claim: s.claim, since: now };
    }
  }

  /** This device stops being the source (user choice or leaving). */
  resign(): void {
    if (this.isSelf) this.#status = { kind: "none", term: this.term };
  }

  /** Call from time to time: a silent source becomes "lost" (followers go on alone). */
  tick(now: number): void {
    const s = this.#status;
    if (s.kind === "peer" && now - s.lastHeard > SOURCE_SILENT_MS) {
      this.#status = { kind: "lost", claim: s.claim, since: now };
    }
  }

  #current(): SourceClaim | null {
    const s = this.#status;
    if (s.kind === "self") return { deviceId: this.#self, term: s.term };
    if (s.kind === "peer" || s.kind === "lost") return s.claim;
    return null;
  }
}

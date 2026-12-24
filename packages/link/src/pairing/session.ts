import { randomId } from "../crypto.js";
import type { TransportConnection, TransportPort } from "../transport.js";
import type { EphemeralFactory, PairingKeys } from "./keys.js";
import {
  type AbortReason,
  decodePairing,
  encodePairing,
  type Outgoing,
  type PairingMessage,
} from "./messages.js";

/** Timings of a code pairing (ADR-0009, M7c-T4b addendum). */
export const PAIRING_TIMES = {
  /** A code (and its rendezvous room) is good for this long after it is shown or typed. */
  codeMs: 120_000,
  /** Typed code, but no device shows it after this long: probably a wrong code. */
  noAnswerMs: 20_000,
  /** Numbers shown: both users have this long to compare and answer. */
  compareMs: 90_000,
  /** Never reached the relay in this long: give up with a calm message. */
  networkMs: 15_000,
  /** Re-send what the other side may have missed (the relay keeps nothing). */
  resendMs: 2_000,
  /** After the end, stay a moment to repeat the last word (done / abort). */
  lingerMs: 10_000,
} as const;

export type PairingFailure =
  | "expired"
  | "no-answer"
  | "said-no"
  | "cancelled"
  | "other-said-no"
  | "other-cancelled"
  | "other-expired"
  | "crowded"
  | "tampered"
  | "network"
  /** Something failed on this device (not the other side's fault). */
  | "internal"
  /** The shower already sent the sealed secret, but the other side never said it got it. */
  | "unconfirmed-after-share";

export type PairingState =
  | { phase: "connecting"; expiresAt: number }
  | { phase: "waiting"; expiresAt: number }
  | {
      phase: "comparing";
      digits: string;
      expiresAt: number;
      confirmedHere: boolean;
      confirmedThere: boolean;
    }
  | { phase: "done" }
  | { phase: "failed"; reason: PairingFailure };

export interface PairingDeps {
  transport: TransportPort;
  now: () => number;
  ephemeral: EphemeralFactory;
  random: (length: number) => Uint8Array;
  onChange: (state: PairingState) => void;
}

const FROM_ABORT: Record<AbortReason, PairingFailure> = {
  no: "other-said-no",
  cancel: "other-cancelled",
  expired: "other-expired",
  crowded: "crowded",
  tampered: "tampered",
};
const TO_ABORT: Partial<Record<PairingFailure, AbortReason>> = {
  "said-no": "no",
  cancelled: "cancel",
  expired: "expired",
  crowded: "crowded",
  tampered: "tampered",
  internal: "cancel",
};

/**
 * What both sides of a code pairing share: the rendezvous connection, a serial queue (every
 * frame and tick is handled to the end before the next), deadlines and the way it ends.
 * Neither side hands the room secret out before both users said the numbers match.
 */
export abstract class RendezvousSession {
  protected readonly deps: PairingDeps;
  protected readonly room: string;
  readonly myId: string;
  protected state: PairingState;
  protected peerId: string | null = null;
  protected keys: PairingKeys | null = null;
  #connection: TransportConnection | null = null;
  #started = false;
  #opened = false;
  #reconnectAt = 0;
  #startedAt: number;
  #lastResend = Number.NEGATIVE_INFINITY;
  #endedAt: number | null = null;
  #queue: Promise<void> = Promise.resolve();

  constructor(room: string, deps: PairingDeps) {
    this.deps = deps;
    this.room = room;
    this.myId = randomId(deps.random);
    this.#startedAt = deps.now();
    this.state = { phase: "connecting", expiresAt: this.#startedAt + PAIRING_TIMES.codeMs };
  }

  get current(): PairingState {
    return this.state;
  }

  start(): void {
    if (this.#started) return;
    this.#started = true;
    this.deps.onChange(this.state);
    this.#run(async () => {
      await this.prepare();
      this.#connect();
    });
  }

  /** Call about once a second: re-sends, deadlines, reconnection, closing after the end. */
  tick(): void {
    this.#run(() => this.#tick());
  }

  /** The user says both numbers match. */
  yes(): void {
    this.#run(async () => {
      if (this.state.phase !== "comparing" || this.state.confirmedHere) return;
      this.set({ ...this.state, confirmedHere: true });
      await this.confirmed();
    });
  }

  /** The user says the numbers differ. */
  no(): void {
    this.#run(async () => this.fail("said-no"));
  }

  cancel(): void {
    this.#run(async () => this.fail("cancelled"));
  }

  /** Closes everything at once (screen left). Ends as cancelled if still running. */
  dispose(): void {
    if (this.#live()) {
      this.fail("cancelled");
    }
    this.#close();
  }

  protected abstract prepare(): Promise<void>;
  protected abstract handle(message: PairingMessage): Promise<void>;
  protected abstract resend(): Promise<void>;
  protected abstract confirmed(): Promise<void>;

  protected send(message: Outgoing): void {
    this.#connection?.send(encodePairing(message));
  }

  /** Once ended, nothing changes the state again (late async work after a dispose). */
  protected set(state: PairingState): void {
    if (!this.#live()) return;
    this.state = state;
    this.deps.onChange(state);
  }

  protected comparing(digits: string): void {
    const expiresAt = this.deps.now() + PAIRING_TIMES.compareMs;
    this.set({
      phase: "comparing",
      digits,
      expiresAt,
      confirmedHere: false,
      confirmedThere: false,
    });
  }

  /** Ends with success unless the pairing already ended meanwhile (disposed, failed). */
  protected finish(): boolean {
    if (!this.#live()) return false;
    this.#endedAt = this.deps.now();
    this.set({ phase: "done" });
    return true;
  }

  /** Still running: checked again after every await (a dispose can land in between). */
  protected get running(): boolean {
    return this.#live();
  }

  /** Ends the pairing here and tells the other side why (best effort, repeated each tick while lingering). */
  protected fail(reason: PairingFailure): void {
    if (!this.#live()) return;
    this.#endedAt = this.deps.now();
    this.keys = null; // nothing derived survives a failure
    this.set({ phase: "failed", reason: this.shared() ? "unconfirmed-after-share" : reason });
    this.#sendAbort();
  }

  /** A third device used the code: tell it too, then end with the usual abort to the peer. */
  protected crowdedBy(other: string): void {
    if (!this.#live()) return;
    if (other !== this.peerId)
      this.send({ t: "abort", from: this.myId, to: other, why: "crowded" });
    this.fail("crowded");
  }

  protected abortFrom(message: Extract<PairingMessage, { t: "abort" }>): void {
    if (message.to !== this.myId) return;
    // From the peer: any reason. From anyone else: only "crowded" (they saw a third device).
    if (message.from === this.peerId) {
      this.fail(FROM_ABORT[message.why]);
      this.#close(); // the other side has gone: nothing left to repeat
    } else if (message.why === "crowded") this.fail("crowded"); // and tell our peer
  }

  #sendAbort(): void {
    const reason = this.state.phase === "failed" ? this.state.reason : "cancelled";
    const why = TO_ABORT[reason] ?? (reason === "unconfirmed-after-share" ? "expired" : undefined);
    if (why && this.peerId) this.send({ t: "abort", from: this.myId, to: this.peerId, why });
  }

  #live(): boolean {
    return this.state.phase !== "done" && this.state.phase !== "failed";
  }

  #run(work: () => Promise<void> | void): void {
    // A thrown error is a local fault (storage, WebCrypto), not proof of interference.
    this.#queue = this.#queue.then(work).catch(() => this.fail("internal"));
  }

  #connect(): void {
    if (this.#connection || this.#endedAt !== null) return;
    this.#connection = this.deps.transport.connect(this.room, {
      open: () => this.#run(() => this.#onOpen()),
      frame: (text) => this.#run(() => this.#frame(text)),
      close: () => {
        this.#connection = null;
        this.#reconnectAt = this.deps.now() + PAIRING_TIMES.resendMs;
      },
    });
  }

  async #onOpen(): Promise<void> {
    this.#opened = true;
    if (this.state.phase === "connecting") this.set({ ...this.state, phase: "waiting" });
    this.#lastResend = this.deps.now();
    await this.resend();
  }

  async #frame(text: string): Promise<void> {
    if (this.#endedAt !== null && this.state.phase === "failed") return;
    const message = decodePairing(text);
    if (!message || message.from === this.myId) return; // garbage, or our own reflected
    await this.handle(message);
  }

  async #tick(): Promise<void> {
    if (!this.#started) return;
    const now = this.deps.now();
    if (this.#endedAt !== null) {
      if (now - this.#endedAt >= PAIRING_TIMES.lingerMs) this.#close();
      else if (this.state.phase === "failed") this.#sendAbort();
      else this.lingering();
      return;
    }
    if (this.#expired(now)) return;
    if (!this.#connection && now >= this.#reconnectAt) this.#connect();
    if (now - this.#lastResend >= PAIRING_TIMES.resendMs) {
      this.#lastResend = now;
      await this.resend();
    }
  }

  #expired(now: number): boolean {
    const { state } = this;
    if (!this.#opened && now - this.#startedAt >= PAIRING_TIMES.networkMs) this.fail("network");
    else if ("expiresAt" in state && now >= state.expiresAt) this.fail("expired");
    else if (this.noAnswer(now - this.#startedAt)) this.fail("no-answer");
    return !this.#live();
  }

  /** True once this side handed the room secret out (the failure must not say "nothing shared"). */
  protected shared(): boolean {
    return false;
  }

  /** After a success: repeat the last word while the other side may still need it. */
  protected lingering(): void {}

  /** Only the side that typed the code gives up early when nobody shows it. */
  protected noAnswer(_elapsedMs: number): boolean {
    return false;
  }

  #close(): void {
    const connection = this.#connection;
    this.#connection = null;
    this.#endedAt ??= this.deps.now();
    connection?.close();
  }
}

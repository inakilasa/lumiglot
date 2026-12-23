// One linked-devices room (ADR-0009 §6, M7c-T3): forwards opaque text frames to the other
// sockets of the room. Never parses, stores or logs a frame. Runtime-free so it can be tested
// with fake sockets; `object.ts` binds it to a Durable Object with the hibernation API.
import {
  CLOSE,
  KEEPALIVE_PING,
  MAX_DEVICES,
  MAX_FRAME_CHARS,
  type RoomCloseReason,
} from "@lumiglot/link-relay/protocol";
import { ROOM_LIMITS } from "./limits";
import { TokenBucket } from "./token-bucket";

/** The part of a hibernatable server WebSocket the room uses. */
export interface RoomSocket {
  readonly readyState: number;
  send(text: string): void;
  close(code: number, reason: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

/** The part of the Durable Object state the room uses. */
export interface RoomHost<S extends RoomSocket> {
  /** Accepted sockets, also those that survived a hibernation. */
  sockets(): S[];
  /** Schedules the idle check unless one is already scheduled. */
  ensureAlarm(at: number): Promise<void>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
  now(): number;
}

const OPEN = 1;
const MINUTE_MS = 60_000;

/** Per socket, in memory only. Rebuilt (full buckets) after a hibernation. */
interface SocketState {
  frames: TokenBucket;
  chars: TokenBucket;
  seen: number;
}

/** The only thing kept with a socket: when it last sent a frame (minute resolution). */
function seenFrom(attachment: unknown): number {
  if (typeof attachment !== "object" || attachment === null || !("seen" in attachment)) return 0;
  const seen = attachment.seen;
  return typeof seen === "number" && Number.isFinite(seen) ? seen : 0;
}

export class RoomCore<S extends RoomSocket> {
  readonly #host: RoomHost<S>;
  readonly #state = new WeakMap<S, SocketState>();
  #joins: number[] = [];

  constructor(host: RoomHost<S>) {
    this.#host = host;
  }

  /** Before accepting a socket: null to accept, or why it must be refused. */
  admit(): RoomCloseReason | null {
    const now = this.#host.now();
    this.#joins = this.#joins.filter((at) => now - at < MINUTE_MS);
    this.#joins.push(now);
    if (this.#joins.length > ROOM_LIMITS.joinsPerMinute) return "tooFast";
    return this.#open().length >= MAX_DEVICES ? "full" : null;
  }

  /** After `acceptWebSocket`. */
  async joined(socket: S): Promise<void> {
    const now = this.#host.now();
    socket.serializeAttachment({ seen: now });
    this.#state.set(socket, this.#fresh(now));
    await this.#host.ensureAlarm(now + ROOM_LIMITS.idleCheckMs);
  }

  message(socket: S, data: string | ArrayBuffer): void {
    if (data === KEEPALIVE_PING) return; // answered by the runtime; never forwarded
    if (typeof data !== "string") {
      this.#close(socket, "badRequest");
      return;
    }
    const refused = this.#check(socket, data);
    if (refused !== null) {
      this.#close(socket, refused);
      return;
    }
    for (const other of this.#open()) {
      if (other === socket) continue;
      try {
        other.send(data);
      } catch {
        // A socket that is going away must not stop the others.
      }
    }
  }

  /** Why this frame closes its sender, or null to forward it (and note the sender as seen). */
  #check(socket: S, data: string): RoomCloseReason | null {
    if (data.length > MAX_FRAME_CHARS) return "tooBig";
    const now = this.#host.now();
    const state = this.#stateOf(socket, now);
    if (!state.frames.take(1, now) || !state.chars.take(data.length, now)) return "tooFast";
    this.#markSeen(socket, state, now);
    return null;
  }

  /** `webSocketClose` / `webSocketError`. */
  async left(socket: S): Promise<void> {
    if (this.#open().some((other) => other !== socket)) return;
    await this.#host.deleteAlarm();
  }

  /** Closes sockets that sent no frame for `idleMs`; reschedules while any is left. */
  async alarm(): Promise<void> {
    const now = this.#host.now();
    for (const socket of this.#open()) {
      if (now - this.#stateOf(socket, now).seen > ROOM_LIMITS.idleMs) this.#close(socket, "idle");
    }
    if (this.#open().length > 0) await this.#host.setAlarm(now + ROOM_LIMITS.idleCheckMs);
  }

  #open(): S[] {
    return this.#host.sockets().filter((socket) => socket.readyState === OPEN);
  }

  #fresh(now: number, seen = now): SocketState {
    return {
      frames: new TokenBucket(ROOM_LIMITS.frameBurst, ROOM_LIMITS.framesPerSecond, now),
      chars: new TokenBucket(ROOM_LIMITS.charBurst, ROOM_LIMITS.charsPerSecond, now),
      seen,
    };
  }

  #stateOf(socket: S, now: number): SocketState {
    let state = this.#state.get(socket);
    if (!state) {
      state = this.#fresh(now, seenFrom(socket.deserializeAttachment()));
      this.#state.set(socket, state);
    }
    return state;
  }

  #markSeen(socket: S, state: SocketState, now: number): void {
    if (now - state.seen < ROOM_LIMITS.seenResolutionMs) return;
    state.seen = now;
    socket.serializeAttachment({ seen: now });
  }

  #close(socket: S, reason: RoomCloseReason): void {
    try {
      socket.close(CLOSE[reason], reason);
    } catch {
      // Already closing.
    }
  }
}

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
import { z } from "zod";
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
  /** When the runtime last answered this socket's keep-alive ping, if ever. */
  lastPing(socket: S): number | null;
  /** Schedules the idle check unless one is already scheduled. */
  ensureAlarm(at: number): Promise<void>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
  now(): number;
  /** Random id for a new socket (identity must not depend on object identity after a wake). */
  newId(): string;
}

const OPEN = 1;
const MINUTE_MS = 60_000;
const Bucket = z.strictObject({ tokens: z.number().finite(), at: z.number().finite() });
/**
 * All a socket carries across a hibernation: a random id, when it last sent a frame, and its
 * rate buckets (so going quiet until the object hibernates does not refill them). No content.
 */
const Attachment = z.strictObject({
  id: z.string().max(64),
  seen: z.number().finite(),
  frames: Bucket,
  chars: Bucket,
  /** Set when the room closed this socket, so a frame still in flight after a wake is dropped. */
  closed: z.literal(true).optional(),
});
type Attachment = z.infer<typeof Attachment>;

interface SocketState {
  id: string;
  closed?: true;
  seen: number;
  frames: TokenBucket;
  chars: TokenBucket;
}

export class RoomCore<S extends RoomSocket> {
  readonly #host: RoomHost<S>;
  readonly #state = new WeakMap<S, SocketState>();
  /** Join attempts in the last minute (memory only: an empty room has no one to slow down). */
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
    this.#closeDead(now, false);
    return this.#open().length >= MAX_DEVICES ? "full" : null;
  }

  /** After `acceptWebSocket`. */
  async joined(socket: S): Promise<void> {
    const now = this.#host.now();
    const state: SocketState = { id: this.#host.newId(), ...this.#buckets(now), seen: now };
    this.#state.set(socket, state);
    this.#save(socket, state);
    await this.#host.ensureAlarm(now + ROOM_LIMITS.idleCheckMs);
  }

  message(socket: S, data: string | ArrayBuffer): void {
    // A sender this room closed may still have frames in flight: drop them. A sender that is
    // closing by itself is not dropped: its goodbye comes right before its close.
    if (data === KEEPALIVE_PING || this.#stateOf(socket, this.#host.now()).closed) return;
    if (typeof data !== "string") {
      this.#close(socket, "badRequest");
      return;
    }
    const refused = this.#check(socket, data);
    if (refused !== null) {
      this.#close(socket, refused);
      return;
    }
    const now = this.#host.now();
    const sender = this.#stateOf(socket, now).id;
    for (const other of this.#open()) {
      if (other === socket || this.#stateOf(other, now).id === sender) continue;
      try {
        other.send(data);
      } catch {
        // A socket that is going away must not stop the others.
      }
    }
  }

  /** `webSocketClose` / `webSocketError`: the leaving socket is no longer OPEN. */
  async left(socket: S): Promise<void> {
    if (this.#open().some((other) => other !== socket)) return;
    await this.#host.deleteAlarm();
  }

  /** Closes idle and dead sockets; reschedules while any is left. */
  async alarm(): Promise<void> {
    const now = this.#host.now();
    this.#closeDead(now, true);
    if (this.#open().length > 0) await this.#host.setAlarm(now + ROOM_LIMITS.idleCheckMs);
  }

  /** Why this frame closes its sender, or null to forward it (state saved for hibernation). */
  #check(socket: S, data: string): RoomCloseReason | null {
    if (data.length > MAX_FRAME_CHARS) return "tooBig";
    const now = this.#host.now();
    const state = this.#stateOf(socket, now);
    if (!state.frames.take(1, now) || !state.chars.take(data.length, now)) return "tooFast";
    state.seen = now;
    this.#save(socket, state);
    return null;
  }

  /** Dead = no frame and no keep-alive for `staleMs`; idle (alarm only) = no frame for `idleMs`. */
  #closeDead(now: number, alsoIdle: boolean): void {
    for (const socket of this.#open()) {
      const seen = this.#stateOf(socket, now).seen;
      const heard = Math.max(seen, this.#host.lastPing(socket) ?? 0);
      const dead = now - heard > ROOM_LIMITS.staleMs;
      if (dead || (alsoIdle && now - seen > ROOM_LIMITS.idleMs)) this.#close(socket, "idle");
    }
  }

  #open(): S[] {
    return this.#host.sockets().filter((socket) => socket.readyState === OPEN);
  }

  #buckets(now: number, saved?: Attachment): Pick<SocketState, "frames" | "chars"> {
    const { frameBurst, framesPerSecond, frameStart, charBurst, charsPerSecond } = ROOM_LIMITS;
    return {
      frames: new TokenBucket(frameBurst, framesPerSecond, now, saved?.frames, frameStart),
      chars: new TokenBucket(charBurst, charsPerSecond, now, saved?.chars),
    };
  }

  /** After a wake the state comes back from the attachment; a broken one counts as idle. */
  #stateOf(socket: S, now: number): SocketState {
    let state = this.#state.get(socket);
    if (!state) {
      const saved = Attachment.safeParse(socket.deserializeAttachment());
      state = saved.success
        ? {
            id: saved.data.id,
            seen: saved.data.seen,
            ...(saved.data.closed ? { closed: true as const } : {}),
            ...this.#buckets(now, saved.data),
          }
        : { id: this.#host.newId(), seen: 0, ...this.#buckets(now) };
      this.#state.set(socket, state);
    }
    return state;
  }

  #save(socket: S, state: SocketState): void {
    const attachment: Attachment = {
      id: state.id,
      seen: state.seen,
      frames: state.frames.state(),
      chars: state.chars.state(),
      ...(state.closed ? { closed: true as const } : {}),
    };
    socket.serializeAttachment(attachment);
  }

  /**
   * Marks the socket closed by the room (kept across a hibernation): frames it still has in
   * flight are dropped. A socket the *client* closes is not marked: its last frame (a goodbye)
   * arrives right before its close and is forwarded.
   */
  #close(socket: S, reason: RoomCloseReason): void {
    const state = this.#stateOf(socket, this.#host.now());
    state.closed = true;
    try {
      this.#save(socket, state);
    } catch {
      // Attachment not writable any more: the in-memory mark still holds until a wake.
    }
    try {
      socket.close(CLOSE[reason], reason);
    } catch {
      // Already closing.
    }
  }
}

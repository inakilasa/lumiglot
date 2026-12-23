import type { TransportConnection, TransportHandlers, TransportPort } from "@lumiglot/link";
import { DEFAULT_RELAY_URL } from "@lumiglot/providers";
import {
  closeReasonOf,
  KEEPALIVE_PING,
  KEEPALIVE_PONG,
  MAX_FRAME_CHARS,
  ROOM_ID,
  ROOM_PATH_PREFIX,
  type RoomCloseReason,
} from "./room-protocol.js";

/** Why a connection ended: a room decision, a normal close, the network, or a bad room id. */
export type RelayCloseReason = RoomCloseReason | "normal" | "network" | "badRoomId" | "badRelayUrl";

/** The part of the browser `WebSocket` this adapter uses (a fake in tests). */
export interface SocketLike {
  readonly readyState: number;
  readonly bufferedAmount: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface RelayTransportOptions {
  /** The relay the app already uses for subtitles (`DEFAULT_RELAY_URL` unless self-hosted). */
  relayUrl?: string;
  createSocket?: (url: string) => SocketLike;
  /** Runs `fn` every `ms` until the returned function is called. */
  every?: (ms: number, fn: () => void) => () => void;
  now?: () => number;
  keepaliveMs?: number;
  /**
   * Frames are dropped (the protocol copes) while this much is still waiting to go out.
   * Default 6 MiB: one whole subtitle track (≤ ~4.2 M characters, sent in one go by
   * `@lumiglot/link`) fits.
   */
  maxBufferedBytes?: number;
  /**
   * Runs `fn` once after `ms` (closing). A socket closed right after it sent a frame (the link's
   * goodbye) waits this long before its close frame, so that frame reaches the room first: a
   * room deployed before M7c-T4 drops frames from a socket whose close it has already read.
   * Without a recent frame it closes at once (a rename or a hidden page never holds a seat).
   */
  later?: (ms: number, fn: () => void) => void;
  closeLingerMs?: number;
  /** For diagnostics and the T4/T5 UI ("room full"); the link itself only sees `close`. */
  onClosed?: (reason: RelayCloseReason) => void;
}

const OPEN = 1;
const NORMAL_CODES = new Set([1000, 1001]);
const DEFAULT_KEEPALIVE_MS = 40_000;
const DEFAULT_MAX_BUFFERED = 6 * 1024 * 1024;
const DEFAULT_CLOSE_LINGER_MS = 300;
/** Without a pong for this many keep-alive periods the connection is treated as dead. */
const MISSED_PONGS = 2.5;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * `wss://<relay>/link/v1/rooms/<id>`, or null when the relay URL or the room id is not
 * acceptable: https on the default port without credentials (plain http only for a relay
 * on this machine, during development).
 */
export function roomUrl(relayUrl: string, roomId: string): string | null {
  if (!ROOM_ID.test(roomId)) return null;
  let relay: URL;
  try {
    relay = new URL(relayUrl);
  } catch {
    return null;
  }
  const clean = relay.username === "" && relay.password === "" && relay.search === "";
  // A relay at a sub-path would get rooms at its root: refuse rather than guess.
  if (!clean || relay.pathname !== "/" || relay.hash !== "") return null;
  const local = LOCAL_HOSTS.has(relay.hostname);
  if (relay.protocol === "https:" && (relay.port === "" || local)) {
    return `wss://${relay.host}${ROOM_PATH_PREFIX}${roomId}`;
  }
  if (relay.protocol === "http:" && local) return `ws://${relay.host}${ROOM_PATH_PREFIX}${roomId}`;
  return null;
}

export function relayCloseReason(code: number): RelayCloseReason {
  return closeReasonOf(code) ?? (NORMAL_CODES.has(code) ? "normal" : "network");
}

const defaultEvery = (ms: number, fn: () => void) => {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
};

/** Wraps a standard `WebSocket` (browser, or Node ≥ 22 in tests). */
export function socketFrom(ws: WebSocket): SocketLike {
  const like: SocketLike = {
    get readyState() {
      return ws.readyState;
    },
    get bufferedAmount() {
      return ws.bufferedAmount;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send: (data) => ws.send(data),
    close: (code, reason) => ws.close(code, reason),
  };
  ws.onopen = (event) => like.onopen?.(event);
  ws.onmessage = (event) => like.onmessage?.({ data: event.data });
  ws.onclose = (event) => like.onclose?.({ code: event.code });
  ws.onerror = (event) => like.onerror?.(event);
  return like;
}

const browserSocket = (url: string): SocketLike => socketFrom(new WebSocket(url));

/**
 * `TransportPort` over the relay room (ADR-0009 §6). One WebSocket per `connect`; no
 * reconnection here (`LinkPeer` does it with backoff). Incoming frames are only size- and
 * type-checked: `LinkPeer` validates every frame with zod before decrypting it.
 */
export function createRelayTransport(options: RelayTransportOptions = {}): TransportPort {
  return {
    connect: (roomId, handlers) => new RelayConnection(roomId, handlers, options),
  };
}

/** One WebSocket to one room. `handlers.close` is called once, unless the link closed it. */
class RelayConnection implements TransportConnection {
  readonly #handlers: TransportHandlers;
  readonly #options: RelayTransportOptions;
  readonly #now: () => number;
  readonly #keepaliveMs: number;
  #socket: SocketLike | null = null;
  #done = false;
  #lastHeard: number;
  #lastSent = Number.NEGATIVE_INFINITY;
  #stopKeepalive: () => void = () => undefined;

  constructor(roomId: string, handlers: TransportHandlers, options: RelayTransportOptions) {
    this.#handlers = handlers;
    this.#options = options;
    this.#now = options.now ?? Date.now;
    this.#keepaliveMs = options.keepaliveMs ?? DEFAULT_KEEPALIVE_MS;
    this.#lastHeard = this.#now();
    const relayUrl = options.relayUrl ?? DEFAULT_RELAY_URL;
    const url = roomUrl(relayUrl, roomId);
    if (url === null) {
      const reason = ROOM_ID.test(roomId) ? "badRelayUrl" : "badRoomId";
      queueMicrotask(() => this.#finish(reason));
      return;
    }
    try {
      this.#socket = (options.createSocket ?? browserSocket)(url);
    } catch {
      queueMicrotask(() => this.#finish("network"));
      return;
    }
    this.#listen(this.#socket);
  }

  send(text: string): void {
    const ws = this.#socket;
    if (this.#done || !ws || ws.readyState !== OPEN || text.length > MAX_FRAME_CHARS) return;
    if (ws.bufferedAmount > (this.#options.maxBufferedBytes ?? DEFAULT_MAX_BUFFERED)) return;
    ws.send(text);
    this.#lastSent = this.#now();
  }

  close(): void {
    if (this.#done) return;
    this.#done = true;
    this.#stopKeepalive();
    const socket = this.#socket;
    if (!socket) return;
    detach(socket);
    const linger = this.#options.closeLingerMs ?? DEFAULT_CLOSE_LINGER_MS;
    const later = this.#options.later ?? ((ms, fn) => void setTimeout(fn, ms));
    const justSent = this.#now() - this.#lastSent < linger;
    if (socket.readyState === OPEN && justSent) later(linger, () => socket.close(1000, "bye"));
    else socket.close(1000, "bye");
  }

  #listen(ws: SocketLike): void {
    ws.onopen = () => {
      if (this.#done) return;
      this.#lastHeard = this.#now();
      this.#stopKeepalive = (this.#options.every ?? defaultEvery)(this.#keepaliveMs, () =>
        this.#keepalive(ws),
      );
      this.#handlers.open();
    };
    ws.onmessage = ({ data }) => {
      if (this.#done || typeof data !== "string") return;
      this.#lastHeard = this.#now(); // anything from the relay proves the path is alive
      if (data === KEEPALIVE_PONG || data.length > MAX_FRAME_CHARS) return;
      this.#handlers.frame(data);
    };
    ws.onclose = ({ code }) => this.#finish(relayCloseReason(code));
    ws.onerror = () => undefined; // `close` always follows
  }

  #keepalive(ws: SocketLike): void {
    if (this.#now() - this.#lastHeard > this.#keepaliveMs * MISSED_PONGS) {
      ws.close();
      this.#finish("network");
      return;
    }
    if (ws.readyState === OPEN) ws.send(KEEPALIVE_PING);
  }

  #finish(reason: RelayCloseReason): void {
    if (this.#done) return;
    this.#done = true;
    this.#stopKeepalive();
    if (this.#socket) detach(this.#socket);
    this.#options.onClosed?.(reason);
    this.#handlers.close();
  }
}

function detach(socket: SocketLike): void {
  socket.onopen = null;
  socket.onmessage = null;
  socket.onclose = null;
  socket.onerror = null;
}

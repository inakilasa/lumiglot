import { reconnectDelay } from "./backoff.js";
import type { RandomBytes, RoomKeys } from "./crypto.js";
import { randomId } from "./crypto.js";
import { INITIAL_LINK, type LinkEvent, type LinkState, linkStep } from "./link-state.js";
import { PeerRegistry } from "./peer-registry.js";
import type { Message, Role } from "./protocol.js";
import { SecureChannel } from "./secure-channel.js";
import type { TransportConnection, TransportPort } from "./transport.js";

const HELLO_FIRST_GAP_MS = 3_000;
const HELLO_MAX_GAP_MS = 60_000;

export interface PeerConfig {
  keys: RoomKeys;
  transport: TransportPort;
  deviceId: string;
  roles: Role[];
  label: string;
  /** Local clock in ms. The app passes `Date.now` (keeps running while a phone sleeps). */
  now: () => number;
  random: RandomBytes;
}

export type Rejection = { from: "frame" | "peer"; error: string };

/**
 * One device's connection to a room: lifecycle, encryption, liveness and reconnection.
 * Knows nothing about film time; `LinkDevice` builds on it. The caller drives it with
 * `tick()` (about once a second; it sends nothing unless something is due).
 */
export class LinkPeer {
  readonly config: PeerConfig;
  readonly peers: PeerRegistry;
  #roles: Role[];
  #state: LinkState = INITIAL_LINK;
  #channel: SecureChannel | null = null;
  #connection: TransportConnection | null = null;
  #reconnectAt: number | null = null;
  #helloAt = 0;
  #helloGap = HELLO_FIRST_GAP_MS;
  readonly #askedAt = new Map<string, number>();
  readonly #answeredAt = new Map<string, number>();
  #closeCurrent: () => void = () => undefined;
  readonly #inflight = new Set<Promise<void>>();
  onMessage: (message: Message, from: string, session: string) => void = () => undefined;
  onLive: (deviceId: string) => void = () => undefined;
  onResync: () => void = () => undefined;
  onRejected: (rejection: Rejection) => void = () => undefined;

  constructor(config: PeerConfig) {
    this.config = config;
    this.#roles = config.roles;
    this.peers = new PeerRegistry(() => randomId(config.random));
  }

  get state(): LinkState {
    return this.#state;
  }

  /** What this device is now (informative: shown to peers in the next hello). */
  setRoles(roles: Role[]): void {
    this.#roles = roles;
  }

  pair(): void {
    this.#step({ type: "pair" });
  }

  async unlink(): Promise<void> {
    await this.send({ t: "bye" });
    this.#step({ type: "unlink" });
  }

  suspend(): void {
    this.#step({ type: "suspend" });
  }

  resume(): void {
    this.#step({ type: "resume" });
  }

  /**
   * Proves this device again to a peer it counts as live but that does not answer (our proof
   * may have been lost), asking for an answer (`live: false`). Same frame as any first hello.
   */
  reprove(deviceId: string): void {
    const peer = this.peers.list().find((p) => p.deviceId === deviceId);
    if (peer) this.#sayHello({ deviceId, session: peer.session }, true);
  }

  /** Resolves when every frame received or sent so far has been processed (tests, shutdown). */
  async settled(): Promise<void> {
    while (this.#inflight.size > 0) await Promise.allSettled([...this.#inflight]);
  }

  /**
   * Best effort, never rejects: false when not connected (nothing is queued for later) or
   * the message could not be sealed (too large).
   */
  send(message: Message): Promise<boolean> {
    return this.#track(this.#send(message).catch(() => false));
  }

  #track<T>(work: Promise<T>): Promise<T> {
    const done = work.then(() => undefined);
    this.#inflight.add(done);
    void done.finally(() => this.#inflight.delete(done));
    return work;
  }

  async #send(message: Message): Promise<boolean> {
    const channel = this.#channel;
    const connection = this.#connection;
    if (!channel || !connection || !this.#state.transportUp) return false;
    const frame = await channel.seal(message);
    if (this.#connection !== connection) return false;
    connection.send(frame);
    return true;
  }

  tick(): void {
    const now = this.config.now();
    if (this.#reconnectAt !== null && now >= this.#reconnectAt) {
      this.#reconnectAt = null;
      this.#connect();
    }
    if (this.#state.transportUp && this.peers.size === 0 && now - this.#helloAt >= this.#helloGap) {
      this.#helloGap = Math.min(HELLO_MAX_GAP_MS, this.#helloGap * 2);
      this.#sayHello(null);
    }
    if (this.peers.expire(now).length > 0 && this.peers.size === 0) {
      this.#step({ type: "peers-gone" });
    }
  }

  #step(event: LinkEvent): void {
    const { state, effects } = linkStep(this.#state, event);
    this.#state = state;
    for (const effect of effects) {
      if (effect === "connect") this.#connect();
      else if (effect === "disconnect") this.#disconnect();
      else if (effect === "resync") this.#resync();
      else this.#scheduleRetry();
    }
  }

  #connect(): void {
    this.#disconnect();
    this.#reconnectAt = null;
    const channel = new SecureChannel(
      this.config.keys,
      this.config.deviceId,
      randomId(this.config.random),
      (deviceId, session) => this.peers.isLive(deviceId, session),
    );
    let current = true;
    const connection = this.config.transport.connect(this.config.keys.roomId, {
      open: () => current && this.#step({ type: "transport-open" }),
      frame: (text) =>
        current && void this.#track(this.#receive(channel, text).catch(() => undefined)),
      close: () => {
        if (!current) return;
        current = false;
        if (this.#connection === connection) this.#connection = null;
        this.#channel = null;
        this.peers.reset();
        this.#step({ type: "transport-closed" });
      },
    });
    this.#channel = channel;
    this.#connection = connection;
    this.#closeCurrent = () => {
      current = false;
    };
  }

  #disconnect(): void {
    this.#closeCurrent();
    this.#connection?.close();
    this.#connection = null;
    this.#channel = null;
    this.peers.reset();
    // Any disconnect (unlink, suspend, new connection) cancels a pending retry.
    this.#reconnectAt = null;
  }

  #scheduleRetry(): void {
    const unit = (this.config.random(1)[0] ?? 0) / 256;
    this.#reconnectAt = this.config.now() + reconnectDelay(this.#state.attempt, unit);
  }

  #resync(): void {
    this.peers.reset();
    this.#helloGap = HELLO_FIRST_GAP_MS;
    this.#sayHello(null);
    this.onResync();
  }

  /** `null` = discovery broadcast; otherwise a hello addressed to one device. */
  #sayHello(to: { deviceId: string; session: string } | null, ask = false): void {
    this.#helloAt = this.config.now();
    const { label } = this.config;
    const roles = this.#roles;
    const hello = { t: "hello", challenge: this.peers.challenge, roles, label } as const;
    if (to === null) {
      void this.send({ ...hello, live: false });
      return;
    }
    const echo = this.peers.challengeOf(to.deviceId, to.session);
    const live = !ask && this.peers.isLive(to.deviceId, to.session);
    const addressed = { ...hello, to: to.deviceId, live };
    void this.send(echo === undefined ? addressed : { ...addressed, echo });
  }

  async #receive(channel: SecureChannel, text: string): Promise<void> {
    const opened = await channel.open(text);
    if (channel !== this.#channel) return;
    if (!opened.ok) {
      if (opened.error !== "own-frame") this.onRejected({ from: "frame", error: opened.error });
      return;
    }
    const { message, from, session } = opened;
    const now = this.config.now();
    if (message.t === "hello") {
      this.#onHello(message, { deviceId: from, session, floor: opened.seq }, now);
      return;
    }
    if (!this.peers.touch(from, session, opened.seq, now)) {
      this.onRejected({ from: "peer", error: "not-live" });
      this.#askProof(from, session, now);
      return;
    }
    if (message.t === "bye") {
      this.peers.remove(from);
      if (this.peers.size === 0) this.#step({ type: "peers-gone" });
      return;
    }
    this.onMessage(message, from, session);
  }

  /**
   * A device talks to us but we never got its proof (a hello was lost): ask it directly,
   * at most every 5 s per device so a replaying relay cannot make us chatter.
   */
  #askProof(from: string, session: string, now: number): void {
    if (rateLimited(this.#askedAt, from, 5_000, now)) return;
    this.#sayHello({ deviceId: from, session });
  }

  #onHello(
    message: Extract<Message, { t: "hello" }>,
    sender: { deviceId: string; session: string; floor: number },
    now: number,
  ): void {
    if (message.to !== undefined && message.to !== this.config.deviceId) return;
    const { deviceId, session } = sender;
    this.peers.noteChallenge(deviceId, session, message.challenge);
    const peer = { ...sender, roles: message.roles, label: message.label };
    const becameLive = this.peers.hello(peer, message.echo, now);
    // Discovery, or the sender still waits for our proof: answer (at most once a second per
    // device, so replayed hellos cannot make us chatter). Otherwise stop: no loops.
    const wantsAnswer = message.to === undefined || !message.live;
    if (wantsAnswer && !rateLimited(this.#answeredAt, deviceId, 1_000, now)) {
      this.#sayHello({ deviceId, session });
    }
    if (becameLive) {
      this.#step({ type: "peer-live" });
      this.onLive(deviceId);
    }
  }
}

/** True when `key` acted less than `gapMs` ago; otherwise records now. Maps stay small. */
function rateLimited(map: Map<string, number>, key: string, gapMs: number, now: number): boolean {
  if (now - (map.get(key) ?? Number.NEGATIVE_INFINITY) < gapMs) return true;
  if (map.size > 16) map.clear();
  map.set(key, now);
  return false;
}

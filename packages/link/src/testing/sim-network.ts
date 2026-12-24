import type { TransportConnection, TransportHandlers, TransportPort } from "../transport.js";

/** Seeded PRNG (mulberry32) so every simulated run is reproducible. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One device's path to the relay (each direction). */
export interface PathConditions {
  latencyMs: number;
  /** Uniform extra delay in [0, jitterMs): large jitter also reorders frames. */
  jitterMs: number;
  /** Probability of a rare long stall (Wi-Fi retry, radio wake-up), adding up to 400 ms. */
  spike: number;
  loss: number;
  duplicate: number;
  /** Uplink slower than downlink by this much (what offset estimation cannot see). */
  asymmetryMs: number;
}

export const HOME_WIFI: PathConditions = {
  latencyMs: 25,
  jitterMs: 30,
  spike: 0.03,
  loss: 0.01,
  duplicate: 0.005,
  asymmetryMs: 10,
};

interface Node {
  path: PathConditions;
  online: boolean;
  /** Relay keeps this device's frames (logged, not forwarded): a hostile or stuck relay. */
  held: boolean;
  connections: Set<SimConnection>;
}

interface SimConnection extends TransportConnection {
  room: string;
  node: Node;
  handlers: TransportHandlers;
  open: boolean;
}

/**
 * Discrete-event network on a virtual clock. The relay is modelled as one room per id that
 * forwards each frame to every other connection in it, after the sender's uplink delay and
 * the receiver's downlink delay. Nothing here is a real device or a real relay.
 */
export class SimNetwork {
  now = 0;
  readonly random: () => number;
  readonly #queue: Array<{ at: number; order: number; run: () => void }> = [];
  readonly #nodes = new Map<string, Node>();
  #order = 0;
  /** Frames sent during the current event, drawn for once the devices settled (see #flush). */
  #pending: Array<{ from: SimConnection; text: string }> = [];
  /** Every frame the relay saw, for "the relay sees no plaintext" checks and replays. */
  readonly relayLog: string[] = [];

  constructor(seed: number) {
    this.random = seeded(seed);
  }

  at(time: number, run: () => void): void {
    this.#queue.push({ at: Math.max(time, this.now), order: this.#order++, run });
    this.#queue.sort((a, b) => a.at - b.at || a.order - b.order);
  }

  /** Runs events in time order until `time`; `afterEach` lets devices finish async work. */
  async runUntil(time: number, afterEach: () => Promise<void>): Promise<void> {
    await afterEach();
    this.#flush(); // frames sent outside an event (before this run)
    for (;;) {
      const next = this.#queue[0];
      if (!next || next.at > time) break;
      this.#queue.shift();
      this.now = next.at;
      next.run();
      await afterEach();
      this.#flush();
    }
    this.now = time;
  }

  node(name: string, path: PathConditions): TransportPort {
    const node: Node = { path, online: true, held: false, connections: new Set() };
    this.#nodes.set(name, node);
    return { connect: (room, handlers) => this.#connect(node, room, handlers) };
  }

  /** Network down/up for one device: its connections drop, new ones fail. */
  setOnline(name: string, online: boolean): void {
    const node = this.#nodes.get(name);
    if (!node) throw new Error(`unknown node ${name}`);
    node.online = online;
    if (!online) for (const c of [...node.connections]) this.#drop(c);
  }

  setHeld(name: string, held: boolean): void {
    const node = this.#nodes.get(name);
    if (!node) throw new Error(`unknown node ${name}`);
    node.held = held;
  }

  /** Inject a raw frame as if the relay sent it (replays, forgeries, floods). */
  inject(room: string, text: string, exceptNode?: string): void {
    for (const [name, node] of this.#nodes) {
      if (name === exceptNode) continue;
      for (const c of node.connections) if (c.room === room && c.open) c.handlers.frame(text);
    }
  }

  #delay(path: PathConditions, direction: "up" | "down"): number {
    const spike = this.random() < path.spike ? this.random() * 400 : 0;
    const skew = (direction === "up" ? 1 : -1) * (path.asymmetryMs / 2);
    return Math.max(1, path.latencyMs + skew + this.random() * path.jitterMs + spike);
  }

  #connect(node: Node, room: string, handlers: TransportHandlers): TransportConnection {
    const connection: SimConnection = {
      room,
      node,
      handlers,
      open: false,
      send: (text) => this.#send(connection, text),
      close: () => this.#drop(connection, false),
    };
    const rtt = this.#delay(node.path, "up") + this.#delay(node.path, "down");
    this.at(this.now + rtt, () => {
      if (!node.online) {
        handlers.close();
        return;
      }
      node.connections.add(connection);
      connection.open = true;
      handlers.open();
    });
    return connection;
  }

  #drop(connection: SimConnection, notify = true): void {
    if (!connection.node.connections.delete(connection)) return;
    connection.open = false;
    if (notify) connection.handlers.close();
  }

  #send(from: SimConnection, text: string): void {
    if (!from.open) return;
    this.relayLog.push(text);
    if (from.node.held) return;
    this.#pending.push({ from, text });
  }

  /**
   * Loss and delay are drawn after each event, senders in the order their nodes were added (each sender's frames in its
   * own order): WebCrypto finishes different devices' frames in any order, and drawing in that
   * order would hand a loss to another frame from one run to the next (a flaky test).
   */
  #flush(): void {
    const nodes = [...this.#nodes.values()];
    const rank = (c: SimConnection) => nodes.indexOf(c.node);
    const batch = this.#pending.map((p, i) => ({ ...p, i }));
    this.#pending = [];
    batch.sort((a, b) => rank(a.from) - rank(b.from) || a.i - b.i);
    for (const { from, text } of batch) this.#deliver(from, text);
  }

  #deliver(from: SimConnection, text: string): void {
    if (this.random() < from.node.path.loss) return;
    const atRelay = this.now + this.#delay(from.node.path, "up");
    for (const node of this.#nodes.values()) {
      for (const to of node.connections) {
        if (to === from || to.room !== from.room) continue;
        const copies = this.random() < node.path.duplicate ? 2 : 1;
        for (let i = 0; i < copies; i++) {
          if (this.random() < node.path.loss) continue;
          this.at(
            atRelay + this.#delay(node.path, "down"),
            () => to.open && to.handlers.frame(text),
          );
        }
      }
    }
  }
}

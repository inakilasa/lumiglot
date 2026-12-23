import {
  deriveRoomKeys,
  LinkDevice,
  LinkPeer,
  type LinkPhase,
  newRoomSecret,
  parseRoomSecret,
  type RandomBytes,
  randomId,
  type TransportPort,
} from "@lumiglot/link";
import type { RelayCloseReason } from "@lumiglot/link-relay";
import { type KeyValueStore, type KnownDevice, type StoredLink, saveLink } from "./link-store";

const TICK_MS = 1_000;
/** Known devices are written back at most this often while they stay connected. */
const SEEN_WRITE_MS = 60_000;

export type LinkProblem = "full" | "offline" | "network" | null;

export interface LinkedDeviceView extends KnownDevice {
  connected: boolean;
}

export interface LinkSnapshot {
  phase: LinkPhase;
  problem: LinkProblem;
  label: string;
  devices: LinkedDeviceView[];
}

export interface LinkServiceDeps {
  store: KeyValueStore | null;
  /** The relay transport; `onClosed` says why a connection ended ("full", …). */
  createTransport: (onClosed: (reason: RelayCloseReason) => void) => TransportPort;
  now: () => number;
  random: RandomBytes;
  every: (ms: number, fn: () => void) => () => void;
  /** Page visibility: nothing reconnects while hidden (ADR-0009 §7). */
  visibility: { hidden(): boolean; onChange(fn: () => void): () => void } | null;
  online: () => boolean;
}

/**
 * Owns this device's `LinkDevice` while it is paired (M7c-T4): connects, ticks, pauses while
 * the page is hidden, remembers the devices it met. Created only for paired devices, so
 * nothing connects for anyone who never linked. Showing subtitles and remote control are T5.
 */
export class LinkService {
  #link: StoredLink;
  readonly #deps: LinkServiceDeps;
  #device: LinkDevice | null = null;
  #closeReason: RelayCloseReason | null = null;
  #stops: Array<() => void> = [];
  #listeners = new Set<() => void>();
  #snapshot: LinkSnapshot;
  #generation = 0;
  #disposed = false;

  constructor(link: StoredLink, deps: LinkServiceDeps) {
    this.#link = link;
    this.#deps = deps;
    this.#snapshot = this.#compute();
  }

  get secret(): string {
    return this.#link.secret;
  }

  /** For T5 (screen and remote); null until connected once. */
  get device(): LinkDevice | null {
    return this.#device;
  }

  snapshot(): LinkSnapshot {
    return this.#snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async start(): Promise<void> {
    if (this.#disposed) return;
    const generation = ++this.#generation;
    const secret = parseRoomSecret(this.#link.secret);
    if (!secret) throw new RangeError("stored secret is invalid");
    const keys = await deriveRoomKeys(secret);
    if (generation !== this.#generation) return; // stopped (or restarted) meanwhile
    const deps = this.#deps;
    const transport = deps.createTransport((reason) => {
      if (generation === this.#generation) this.#closeReason = reason;
    });
    const { deviceId, label } = this.#link;
    const peer = new LinkPeer({ keys, transport, deviceId, roles: [], label, ...this.#clock() });
    this.#device = new LinkDevice(peer);
    this.#stops.push(deps.every(TICK_MS, () => this.#tick()));
    if (deps.visibility) this.#stops.push(deps.visibility.onChange(() => this.#onVisibility()));
    peer.pair();
    if (deps.visibility?.hidden()) peer.suspend();
    this.#refresh();
  }

  /** Stops connecting; keeps the link stored (used before a restart or replacement). */
  stop(): void {
    this.#generation += 1;
    for (const stop of this.#stops.splice(0)) stop();
    this.#device?.peer.suspend();
    this.#device = null;
    this.#closeReason = null;
  }

  /** For good: a replaced or unlinked service never restarts (a late rename cannot revive it). */
  dispose(): void {
    this.#disposed = true;
    this.stop();
  }

  /** Says goodbye to the room, then stops for good. The caller deletes the stored link. */
  async leave(): Promise<void> {
    this.#disposed = true;
    await this.#device?.peer.unlink();
    this.stop();
  }

  async rename(label: string): Promise<boolean> {
    return this.#restartWith({ ...this.#link, label });
  }

  /** Unlink everything: a new secret (new room). The other devices must be linked again. */
  async replaceSecret(): Promise<boolean> {
    if (this.#disposed) return false;
    const fresh: StoredLink = {
      ...this.#link,
      secret: newRoomSecret(this.#deps.random),
      // A new device id too, so the relay cannot tie the new room to the old one.
      deviceId: randomId(this.#deps.random),
      pairedAt: this.#deps.now(),
      devices: [],
    };
    // Saved first: if storage fails, nothing changed and the device stays in its room.
    if (!saveLink(fresh, this.#deps.store)) return false;
    await this.#device?.peer.unlink();
    this.stop();
    this.#link = fresh;
    await this.start();
    return true;
  }

  async #restartWith(link: StoredLink): Promise<boolean> {
    if (this.#disposed || !saveLink(link, this.#deps.store)) return false;
    this.stop();
    this.#link = link;
    await this.start();
    return true;
  }

  #clock() {
    return { now: this.#deps.now, random: this.#deps.random };
  }

  #onVisibility(): void {
    const peer = this.#device?.peer;
    if (!peer) return;
    if (this.#deps.visibility?.hidden()) peer.suspend();
    else peer.resume();
    this.#refresh();
  }

  #tick(): void {
    const device = this.#device;
    if (!device) return;
    if (this.#deps.visibility?.hidden()) return; // suspended: nothing to tick or remember
    device.tick();
    if (device.peer.state.transportUp) this.#closeReason = null;
    this.#remember(device);
    this.#refresh();
  }

  /** Adds or updates the devices met in the room (label from their hello, last seen). */
  #remember(device: LinkDevice): void {
    const now = this.#deps.now();
    let changed = false;
    const devices = [...this.#link.devices];
    for (const live of device.peer.peers.list()) {
      const index = devices.findIndex((d) => d.id === live.deviceId);
      const known = devices[index];
      if (known && known.label === live.label && now - known.lastSeen < SEEN_WRITE_MS) continue;
      const entry = { id: live.deviceId, label: live.label, lastSeen: now };
      if (known) devices[index] = entry;
      else devices.push(entry);
      changed = true;
    }
    if (!changed) return;
    this.#link = { ...this.#link, devices };
    saveLink(this.#link, this.#deps.store);
  }

  #refresh(): void {
    const next = this.#compute();
    if (JSON.stringify(next) === JSON.stringify(this.#snapshot)) return;
    this.#snapshot = next;
    for (const listener of this.#listeners) listener();
  }

  #compute(): LinkSnapshot {
    const state = this.#device?.peer.state;
    const live = new Set(this.#device?.peer.peers.list().map((p) => p.deviceId) ?? []);
    const devices = [...this.#link.devices]
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .map((d) => ({ ...d, connected: live.has(d.id) }));
    return {
      phase: state?.phase ?? "connecting",
      problem: state?.transportUp ? null : this.#problem(),
      label: this.#link.label,
      devices,
    };
  }

  #problem(): LinkProblem {
    if (this.#closeReason === "full") return "full";
    if (!this.#deps.online()) return "offline";
    return this.#closeReason === null ? null : "network";
  }
}

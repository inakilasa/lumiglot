import {
  type CueAssembly,
  deriveRoomKeys,
  formatLinkFacts,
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
import {
  type KeyValueStore,
  type KnownDevice,
  loadLink,
  rememberDevices,
  type StoredLink,
  saveLink,
} from "./link-store";
import { claimTab, type TabLock } from "./link-tab";

const TICK_MS = 1_000;

export type LinkProblem = "full" | "offline" | "network" | "other-tab" | null;

export interface LinkedDeviceView extends KnownDevice {
  connected: boolean;
}

/** The film a linked device is showing (from its anchor): what the banner offers a screen for. */
export interface LinkFilm {
  id: string;
  title: string;
  lang: string;
}

export interface LinkSnapshot {
  phase: LinkPhase;
  /** Counts connections: the app's hooks rebind when the device behind the service changed. */
  epoch: number;
  /** Who owns film time: this device, another one, one that went quiet, or nobody. */
  source: "self" | "peer" | "lost" | "none";
  /** What another device is showing, when it is (never when this device is the source). */
  film: LinkFilm | null;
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
  /**
   * Only one tab of the app may be in the room (two would replace each other). `tryAcquire`
   * resolves with the way to let go, or null when another tab holds it; `acquire` waits for it.
   */
  tabLock?: TabLock;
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
  #screenListener: ((track: string, result: CueAssembly) => void) | null = null;
  #generation = 0;
  #epoch = 0;
  #otherTab = false;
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

  /**
   * This device becomes a subtitle screen: it asks the source for the subtitles and hands them
   * to `onCues` (memory only). Returns the way back; leaving makes the device forget them.
   */
  startScreen(onCues: (track: string, result: CueAssembly) => void): () => void {
    this.#screenListener = onCues;
    this.#device?.setScreen(true);
    this.#refresh();
    return () => {
      if (this.#screenListener !== onCues) return;
      this.#screenListener = null;
      this.#device?.setScreen(false);
    };
  }

  /** Link facts for reports (state, role, offset, last correction); no key, room or text. */
  factsLines(): string[] {
    const facts = this.#device?.facts();
    return facts ? formatLinkFacts(facts) : [];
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
    if (this.#deps.tabLock && !(await this.#takeTab(generation))) return;
    if (generation === this.#generation) await this.#connect(generation);
  }

  /** True when this tab owns the link; otherwise waits in the background for the other to go. */
  async #takeTab(generation: number): Promise<boolean> {
    const current = () => generation === this.#generation;
    return claimTab(this.#deps.tabLock, current, {
      keep: (stop) => this.#stops.push(stop),
      waiting: (on) => {
        this.#otherTab = on;
        this.#refresh();
      },
      granted: () => this.#connect(generation),
    });
  }

  async #connect(generation: number): Promise<void> {
    const secret = parseRoomSecret(this.#link.secret);
    if (!secret) throw new RangeError("stored secret is invalid");
    const keys = await deriveRoomKeys(secret);
    if (generation !== this.#generation) return; // stopped (or restarted) meanwhile
    if (this.#stale()) return void this.stop(); // unlinked or re-linked elsewhere: never revive it
    const deps = this.#deps;
    const transport = deps.createTransport((reason) => {
      if (generation === this.#generation) this.#closeReason = reason;
    });
    const { deviceId, label } = this.#link;
    const peer = new LinkPeer({
      keys,
      transport,
      deviceId,
      roles: [],
      label,
      now: deps.now,
      random: deps.random,
    });
    const device = new LinkDevice(peer);
    device.onCues = (track, result) => this.#screenListener?.(track, result);
    device.setScreen(this.#screenListener !== null);
    this.#device = device;
    this.#epoch += 1;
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
    this.#otherTab = false;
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
    if (this.#stale()) {
      this.stop();
      return;
    }
    const next = rememberDevices(this.#link, device.peer.peers.list(), this.#deps.now());
    if (!next) return;
    this.#link = next;
    saveLink(this.#link, this.#deps.store);
  }

  /** The stored link is no longer ours (another tab unlinked or replaced it): do not write it back. */
  #stale(): boolean {
    const stored = loadLink(this.#deps.store);
    return (
      !stored || stored.secret !== this.#link.secret || stored.deviceId !== this.#link.deviceId
    );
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
    const facts = this.#device?.facts();
    const film = facts && facts.source !== "self" ? this.#device?.film : null;
    return {
      phase: state?.phase ?? "connecting",
      epoch: this.#epoch,
      source: facts?.source ?? "none",
      film: film ? { id: film.id, title: film.title, lang: film.lang } : null,
      problem: state?.transportUp ? null : this.#problem(),
      label: this.#link.label,
      devices,
    };
  }

  #problem(): LinkProblem {
    if (this.#otherTab) return "other-tab";
    if (this.#closeReason === "full") return "full";
    if (!this.#deps.online()) return "offline";
    return this.#closeReason === null ? null : "network";
  }
}

import {
  type CueAssembly,
  deriveRoomKeys,
  formatLinkFacts,
  LinkDevice,
  LinkPeer,
  newRoomSecret,
  parseRoomSecret,
  type RandomBytes,
  randomId,
  type TransportPort,
} from "@lumiglot/link";
import type { RelayCloseReason } from "@lumiglot/link-relay";
import {
  computeSnapshot,
  type LinkProblem,
  type LinkSnapshot,
  sourceRolesOf,
} from "./link-snapshot";
import {
  type KeyValueStore,
  loadLink,
  rememberDevices,
  type StoredLink,
  saveLink,
} from "./link-store";
import { TabCoordinator, type TabLock } from "./link-tab";

const TICK_MS = 1_000;

export type { LinkedDeviceView, LinkFilm, LinkProblem, LinkSnapshot } from "./link-snapshot";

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
  /** Only one tab of the app may be in the room (two would replace each other). */
  tabLock?: TabLock;
}

/**
 * Owns this device's `LinkDevice` while it is paired (M7c-T4): connects, ticks, pauses while
 * the page is hidden, remembers the devices it met. Created only for paired devices, so
 * nothing connects for anyone who never linked.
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
  #sawSource = false;
  readonly #tab: TabCoordinator;
  #visibilityStop: (() => void) | null = null;
  #disposed = false;

  constructor(link: StoredLink, deps: LinkServiceDeps) {
    this.#link = link;
    this.#deps = deps;
    this.#tab = new TabCoordinator(
      { lock: deps.tabLock, hidden: () => deps.visibility?.hidden() === true, now: deps.now },
      {
        generation: () => this.#generation,
        keep: (stop) => this.#stops.push(stop),
        connect: (generation) => this.#connect(generation),
        stop: () => this.stop(),
        start: () => this.start(),
        hasDevice: () => this.#device !== null,
        changed: () => this.#refresh(),
      },
    );
    this.#snapshot = this.#compute();
  }

  get secret(): string {
    return this.#link.secret;
  }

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

  /** Link facts for reports; no key, room or text. */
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
    this.#watchVisibility();
    if (this.#deps.tabLock && !(await this.#tab.take(generation))) return;
    if (generation === this.#generation) await this.#connect(generation);
  }

  /** "Use it here": this tab takes the link from the other tab of this device. */
  async takeOverTab(): Promise<void> {
    if (!this.#disposed) await this.#tab.takeOverTab();
  }

  #watchVisibility(): void {
    const visibility = this.#deps.visibility;
    if (visibility && !this.#visibilityStop) {
      this.#visibilityStop = visibility.onChange(() => this.#onVisibility());
    }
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
    device.onSourceChange = () => this.#refresh();
    device.onCues = (track, result) => this.#screenListener?.(track, result);
    device.setScreen(this.#screenListener !== null);
    this.#device = device;
    this.#epoch += 1;
    this.#stops.push(deps.every(TICK_MS, () => this.#tick()));
    peer.pair();
    if (deps.visibility?.hidden()) peer.suspend();
    this.#refresh();
  }

  /** Stops connecting; keeps the link stored. */
  stop(): void {
    this.#generation += 1;
    for (const stop of this.#stops.splice(0)) stop();
    this.#device?.peer.suspend();
    this.#device = null;
    this.#closeReason = null;
    this.#tab.reset();
    this.#sawSource = false;
  }

  /** For good: a replaced or unlinked service never restarts. */
  dispose(): void {
    this.#disposed = true;
    this.#visibilityStop?.();
    this.#visibilityStop = null;
    this.stop();
  }

  /** Says goodbye to the room, then stops for good. */
  async leave(): Promise<void> {
    this.#disposed = true;
    await this.#device?.peer.unlink();
    this.stop();
  }

  async rename(label: string): Promise<boolean> {
    return this.#restartWith({ ...this.#link, label });
  }

  async replaceSecret(): Promise<boolean> {
    if (this.#disposed) return false;
    const fresh: StoredLink = {
      ...this.#link,
      secret: newRoomSecret(this.#deps.random),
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
    const hidden = this.#deps.visibility?.hidden() === true;
    if (this.#tab.onVisibility(hidden)) return;
    const peer = this.#device?.peer;
    if (!peer) return;
    if (hidden) peer.suspend();
    else peer.resume();
    this.#refresh();
  }

  #tick(): void {
    const device = this.#device;
    if (!device) return;
    if (this.#deps.visibility?.hidden()) {
      this.#tab.yieldIfWanted(); // suspended: nothing to tick, but maybe the link to hand over
      return;
    }
    device.tick();
    if (device.peer.state.transportUp) this.#closeReason = null;
    this.#remember(device);
    this.#refresh();
  }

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
    const device = this.#device;
    const facts = device?.facts() ?? null;
    if (facts && facts.source !== "none") this.#sawSource = true;
    return computeSnapshot({
      phase: device?.peer.state.phase ?? null,
      transportUp: device?.peer.state.transportUp ?? false,
      epoch: this.#epoch,
      facts,
      film: device?.film ?? null,
      sourceAnchor: device?.sourceAnchor ?? null,
      sourceRoles: sourceRolesOf(device),
      sawSource: this.#sawSource,
      problem: this.#problem(),
      label: this.#link.label,
      known: this.#link.devices,
      live: new Set(device?.peer.peers.list().map((p) => p.deviceId) ?? []),
    });
  }

  #problem(): LinkProblem {
    if (this.#tab.waiting) return "other-tab";
    if (this.#closeReason === "full") return "full";
    if (!this.#deps.online()) return "offline";
    return this.#closeReason === null ? null : "network";
  }
}

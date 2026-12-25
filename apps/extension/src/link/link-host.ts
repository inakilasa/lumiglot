// The shared tab as the source of a linked room (M8-T5a, docs/adr/0009 addendum). Lives in the
// background: it connects only while the user shares a tab, claims the film time, reports what the
// page script feeds it, serves the subtitles to the phone and hands the phone's commands (already
// checked by the link: term, order, expiry, capabilities) to the frame that holds the box.
import "../shared/zod";
import {
  deriveRoomKeys,
  LinkDevice,
  LinkPeer,
  type LinkPhase,
  parseRoomSecret,
  type RandomBytes,
  type TrackRef,
  type TransportPort,
} from "@lumiglot/link";
import type { RelayCloseReason } from "@lumiglot/link-relay";
import type { FeedState, FeedTrack, ToFeed } from "./feed-messages";
import type { ExtensionLink } from "./link-store";
import { trackId } from "./track-wire";

const TICK_MS = 1_000;
/** This many connections that never opened in a row (while online) = the relay refuses us. */
const UNREACHABLE_AFTER = 3;

export interface HostDeps {
  createTransport(onClosed: (reason: RelayCloseReason) => void): TransportPort;
  now(): number;
  random: RandomBytes;
  every(ms: number, fn: () => void): () => void;
  /** To the frame that holds the box of `tabId` only. */
  toFeed(tabId: number, message: ToFeed): void;
  online(): boolean;
  changed(): void;
}

export type HostProblem = "offline" | "unreachable" | "full" | null;

export interface HostStatus {
  phase: LinkPhase | "off";
  tabId: number | null;
  /** Other devices in the room now (labels from their hello). */
  devices: string[];
  problem: HostProblem;
}

export class LinkHost {
  readonly #deps: HostDeps;
  #device: LinkDevice | null = null;
  #tabId: number | null = null;
  #track: TrackRef | null = null;
  #state: FeedState | null = null;
  #stops: Array<() => void> = [];
  #generation = 0;
  #neverOpened = 0;
  #full = false;

  constructor(deps: HostDeps) {
    this.#deps = deps;
  }

  get tabId(): number | null {
    return this.#tabId;
  }

  /** Starts sharing `tabId` (or moves the share there). Connects only now. */
  async share(link: ExtensionLink, tabId: number): Promise<void> {
    const before = this.#tabId;
    if (before !== null && before !== tabId)
      this.#deps.toFeed(before, { type: "link-share", on: false });
    this.#tabId = tabId;
    this.#track = null;
    this.#state = null;
    if (!this.#device) await this.#connect(link);
    else this.#device.claimSource();
    this.#deps.toFeed(tabId, { type: "link-share", on: true });
    this.#deps.changed();
  }

  /** Stops sharing: the phone is told the source left, the connection closes. */
  async stop(): Promise<void> {
    const tabId = this.#tabId;
    const device = this.#device;
    this.#generation += 1;
    this.#tabId = null;
    this.#device = null;
    for (const stop of this.#stops.splice(0)) stop();
    if (tabId !== null) this.#deps.toFeed(tabId, { type: "link-share", on: false });
    try {
      await device?.releaseSource();
      await device?.peer.unlink();
    } finally {
      this.#deps.changed();
    }
  }

  /** The player now, from the frame that holds the box of the shared tab (checked by the caller). */
  onState(tabId: number, state: FeedState): void {
    if (tabId !== this.#tabId) return;
    this.#state = state;
    this.#observe();
  }

  async onTrack(tabId: number, track: FeedTrack): Promise<void> {
    if (tabId !== this.#tabId) return;
    const id = await trackId(track.lang, track.cues);
    if (tabId !== this.#tabId) return;
    const device = this.#device;
    if (!device) return;
    this.#track =
      track.cues.length > 0 ? { id, title: track.title, lang: track.lang || "und" } : null;
    if (this.#track) device.provideCues(id, track.cues);
    this.#observe();
  }

  status(): HostStatus {
    const device = this.#device;
    const live = device?.peer.peers.list() ?? [];
    return {
      phase: device ? device.peer.state.phase : "off",
      tabId: this.#tabId,
      devices: live.map((peer) => peer.label),
      problem: this.#problem(),
    };
  }

  #problem(): HostProblem {
    if (!this.#device || this.#device.peer.state.transportUp) return null;
    if (!this.#deps.online()) return "offline";
    if (this.#full) return "full";
    return this.#neverOpened >= UNREACHABLE_AFTER ? "unreachable" : null;
  }

  async #connect(link: ExtensionLink): Promise<void> {
    const secret = parseRoomSecret(link.secret);
    if (!secret) throw new RangeError("stored secret is invalid");
    const generation = ++this.#generation;
    const keys = await deriveRoomKeys(secret);
    if (generation !== this.#generation) return;
    const deps = this.#deps;
    let opened = false;
    const transport = deps.createTransport((reason) => {
      if (generation !== this.#generation) return;
      this.#full = reason === "full";
      this.#neverOpened = opened ? 0 : this.#neverOpened + 1;
      opened = false;
      deps.changed();
    });
    const watched: TransportPort = {
      connect: (room, handlers) =>
        transport.connect(room, {
          ...handlers,
          open: () => {
            opened = true;
            this.#neverOpened = 0;
            this.#full = false;
            handlers.open();
          },
        }),
    };
    const peer = new LinkPeer({
      keys,
      transport: watched,
      deviceId: link.deviceId,
      roles: ["source", "screen"],
      label: link.label,
      now: deps.now,
      random: deps.random,
    });
    const device = new LinkDevice(peer);
    device.onCommand = (command) => {
      const tabId = this.#tabId;
      if (tabId === null) return;
      const at = command.kind === "seek" ? { positionMs: command.positionMs ?? 0 } : {};
      deps.toFeed(tabId, { type: "link-command", kind: command.kind, ...at });
    };
    device.onSourceChange = () => deps.changed();
    this.#device = device;
    this.#stops.push(deps.every(TICK_MS, () => this.#tick()));
    peer.pair();
    device.claimSource();
  }

  #tick(): void {
    const device = this.#device;
    if (!device) return;
    const before = JSON.stringify(this.status());
    device.tick();
    if (JSON.stringify(this.status()) !== before) this.#deps.changed();
  }

  #observe(): void {
    const device = this.#device;
    const state = this.#state;
    if (!device || !state) return;
    const now = this.#deps.now();
    const since = Math.max(0, now - state.sampledAt);
    const positionMs = state.positionMs + (state.playing ? state.rate * since : 0);
    device.observe(
      { positionMs, rate: state.rate, playing: state.playing },
      state.caps,
      this.#track,
    );
  }
}

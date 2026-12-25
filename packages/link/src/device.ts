import { AnchorPublisher } from "./anchor-publisher.js";
import type { OffsetEstimate } from "./clock-offset.js";
import { ClockPinger } from "./clock-pinger.js";
import { type CommandBlock, CommandGate, RemoteCommands } from "./commands.js";
import { randomId } from "./crypto.js";
import { CueLink } from "./cue-server.js";
import type { CueAssembly } from "./cue-transfer.js";
import { FollowerClock, filmTimeAt, type PlaybackState } from "./film-clock.js";
import { type LinkFacts, linkFacts } from "./link-facts.js";
import type { LinkPeer } from "./peer.js";
import {
  type AnchorMessage,
  type Capabilities,
  type CommandMessage,
  type Message,
  type MessageOf,
  NO_CAPABILITIES,
  type TrackRef,
  type WireCue,
} from "./protocol.js";
import { SourceElection } from "./source-election.js";

export type { PlaybackState };

/**
 * Film time, roles and commands on top of a `LinkPeer`. The app reads `filmTime()` (which goes
 * on by itself when the link drops) and, as the source, reports its playback with `observe()`.
 */
export class LinkDevice {
  readonly peer: LinkPeer;
  readonly election: SourceElection;
  readonly follower = new FollowerClock();
  readonly #clocks = new ClockPinger();
  readonly #gate = new CommandGate();
  readonly #commands = new RemoteCommands();
  readonly #cues = new CueLink();
  readonly #anchors = new AnchorPublisher();
  #pending: { anchor: AnchorMessage; from: string } | null = null;
  #applied: AnchorMessage | null = null;
  onCommand: (command: CommandMessage) => void = () => undefined;
  onAck: (ack: MessageOf<"ack">) => void = () => undefined;
  onCues: (track: string, result: CueAssembly) => void = () => undefined;
  onSourceChange: () => void = () => undefined;

  constructor(peer: LinkPeer) {
    this.peer = peer;
    this.election = new SourceElection(peer.config.deviceId);
    peer.onMessage = (message, from, session) => this.#onMessage(message, from, session);
    peer.onLive = (deviceId) => this.#onPeerLive(deviceId);
    peer.onResync = () => this.#onResync();
  }

  /** Film time to show; null when nothing is known yet. */
  filmTime(): number | null {
    return this.election.isSelf
      ? this.#anchors.last && filmTimeAt(this.#anchors.last, this.#now())
      : this.follower.now(this.#now());
  }

  /** True while the source is looking for the film position again (subtitles must be held). */
  get held(): boolean {
    if (this.election.isSelf) return this.#anchors.held;
    return this.election.status.kind === "peer" && this.#sourceAnchor()?.held === true;
  }

  get film(): TrackRef | null {
    return this.#sourceAnchor()?.track ?? null;
  }
  get sourceAnchor(): AnchorMessage | null {
    return this.#sourceAnchor();
  }

  /** This device is a subtitle screen: only then does it ask for (and keep) the subtitles. */
  setScreen(on: boolean): void {
    if (this.#cues.setScreen(on)) this.peer.setRoles(on ? ["screen"] : []);
  }

  facts(): LinkFacts {
    return linkFacts({
      phase: this.peer.state.phase,
      self: this.election.isSelf,
      status: this.election.status.kind,
      screen: this.#cues.screen,
      held: this.held,
      offset: this.sourceOffset(),
      correction: this.follower.lastCorrection,
      unansweredMs: this.#clocks.unansweredFor(this.#now(), this.#pingTargets()),
      now: this.#now(),
    });
  }

  /** Offset to the current source (peer − local). */
  sourceOffset(): OffsetEstimate | null {
    const source = this.#sourceId();
    return source ? this.#clocks.estimate(source, this.#now()) : null;
  }

  claimSource(): void {
    const claim = this.election.claim();
    this.#anchors.reset();
    void this.peer.send({ t: "claim", term: claim.term });
    this.onSourceChange();
  }

  async releaseSource(): Promise<void> {
    if (!this.election.isSelf) return;
    const term = this.election.term;
    this.election.resign();
    await this.peer.send({ t: "release", term });
    this.onSourceChange();
  }

  /** Source only: the player's state, as often as convenient; sends only what changed. */
  observe(state: PlaybackState, caps: Capabilities, track: TrackRef | null, held = false): void {
    if (!this.election.isSelf) return;
    const at = this.#now();
    const next = this.#anchors.next({ ...state, at }, { caps, track, held }, this.election.term);
    if (next) void this.peer.send(next);
  }

  /** Remote: returns why the command cannot be sent, or the id it was sent with. */
  command(
    kind: CommandMessage["kind"],
    positionMs?: number,
  ): { blocked: CommandBlock } | { id: string } {
    const source = this.election.status;
    const result = this.#commands.prepare(kind, positionMs, {
      linked: this.peer.state.phase === "linked",
      sourceKnown: source.kind === "peer",
      // Caps of the source's latest anchor, even before the clock is known: "clock-unknown".
      caps: this.#sourceAnchor()?.caps ?? NO_CAPABILITIES,
      offset: this.sourceOffset(),
      term: this.election.term,
      now: this.#now(),
      newId: () => randomId(this.peer.config.random),
    });
    if ("message" in result) void this.peer.send(result.message);
    return "message" in result ? { id: result.message.id } : result;
  }

  /** Serves the subtitles of `track` to screens; false when too large (screens are told so). */
  provideCues(track: string, cues: readonly WireCue[]): boolean {
    return this.#cues.provide(track, cues);
  }

  tick(): void {
    this.peer.tick();
    const now = this.#now();
    const before = this.election.status.kind;
    this.election.tick(now);
    if (this.election.status.kind !== before) this.onSourceChange();
    this.#askCues();
    if (this.peer.state.phase === "linked") this.#cues.drain((m) => void this.peer.send(m));
    for (const again of this.#commands.due(now)) void this.peer.send(again);
    const again = this.election.isSelf ? this.#anchors.takeRepeat(now) : null;
    if (again) void this.peer.send(again);
    const kept = this.election.isSelf ? this.#anchors.prediction(now) : null;
    if (kept) this.observe(kept.state, kept.caps, kept.track, kept.held);
    const targets = this.#pingTargets();
    for (const to of this.#clocks.stalled(now, targets)) this.peer.reprove(to);
    const newId = () => randomId(this.peer.config.random);
    for (const ping of this.#clocks.due(now, targets, newId)) void this.peer.send(ping);
  }

  #now(): number {
    return this.peer.config.now();
  }

  #sourceAnchor(): AnchorMessage | null {
    const pending = this.#pending;
    return pending && pending.from === this.#sourceId() ? pending.anchor : null;
  }

  #sourceId(): string | null {
    const s = this.election.status;
    return s.kind === "peer" || s.kind === "lost" ? s.claim.deviceId : null;
  }

  #onResync(): void {
    this.#clocks.reset();
    this.#commands.forget();
    this.#cues.retrySoon();
  }

  #onPeerLive(deviceId: string): void {
    this.#clocks.rejoined(deviceId);
    this.#clocks.burst(this.#now());
    this.#cues.retrySoon();
    if (this.election.isSelf) {
      void this.peer.send({ t: "claim", term: this.election.term });
      if (this.#anchors.last) void this.peer.send(this.#anchors.last);
    }
  }

  /** Pinged for the clock: the source, else everyone. A mute one gets our proof again (T8). */
  #pingTargets(): string[] {
    if (this.election.isSelf) return [];
    const source = this.#sourceId();
    return source ? [source] : this.peer.peers.list().map((p) => p.deviceId);
  }

  #onMessage(message: Message, from: string, session: string): void {
    const now = this.#now();
    switch (message.t) {
      case "ping":
        if (message.to === this.peer.config.deviceId) {
          const pong = { t: "pong", id: message.id, to: from, t0: message.t0 } as const;
          void this.peer.send({ ...pong, t1: now, t2: this.#now() });
        }
        return;
      case "pong": {
        const accepted = this.#clocks.pong(message, from, this.peer.config.deviceId, now);
        if (accepted && from === this.#sourceId()) this.#applyPending();
        return;
      }
      case "claim":
        this.#onClaim(from, message.term, now);
        return;
      case "release":
        this.election.released({ deviceId: from, term: message.term }, now);
        this.onSourceChange();
        return;
      case "anchor":
        this.#onAnchor(message, from, now);
        return;
      case "cmd":
        this.#onCommandMessage(message, session, now);
        return;
      case "ack":
        if (this.#commands.acked(message.id)) this.onAck(message);
        return;
      case "cues?":
        this.#cues.request(message, from, now);
        return;
      case "cues": {
        const result = this.#cues.chunk(message);
        if (result) this.onCues(message.track, result);
        return;
      }
      default:
        return;
    }
  }

  #onAnchor(message: AnchorMessage, from: string, now: number): void {
    const film = this.film?.id;
    this.#onClaim(from, message.term, now);
    if (this.#isNewer(message, from)) {
      this.#pending = { anchor: message, from };
      this.#applyPending();
    }
    if (this.film?.id !== film) this.onSourceChange(); // the film is part of what apps show
  }

  /** Only the elected source's anchors count, and a late (reordered) one never undoes a newer. */
  #isNewer(anchor: AnchorMessage, from: string): boolean {
    if (this.#sourceId() !== from || this.election.term !== anchor.term) return false;
    const last = this.#pending;
    if (!last || last.from !== from || last.anchor.term !== anchor.term) return true;
    return anchor.rev > last.anchor.rev;
  }

  #onClaim(from: string, term: number, now: number): void {
    const before = this.#sourceId();
    const lostSelf = this.election.heard({ deviceId: from, term }, now);
    if (lostSelf || before !== this.#sourceId()) this.onSourceChange();
    if (this.election.isSelf) void this.peer.send({ t: "claim", term: this.election.term });
  }

  #applyPending(): void {
    const pending = this.#pending;
    const offset = pending && this.#clocks.estimate(pending.from, this.#now());
    if (!pending || !offset) return;
    const { anchor } = pending;
    const fresh = this.#applied !== anchor;
    this.#applied = anchor;
    this.follower.update(anchor, offset.offsetMs, this.#now(), fresh && anchor.jump);
    this.#askCues();
  }

  #onCommandMessage(message: CommandMessage, session: string, now: number): void {
    if (!this.election.isSelf) return;
    const verdict = this.#gate.check(message, session, {
      isSource: this.election.isSelf,
      term: this.election.term,
      caps: this.#anchors.caps,
      sourceNow: now,
    });
    if (verdict.ok && verdict.apply) this.onCommand(message);
    const reason = verdict.ok ? {} : { reason: verdict.reason };
    void this.peer.send({ t: "ack", id: message.id, ok: verdict.ok, ...reason });
  }

  #askCues(): void {
    const track = this.#applied?.track?.id ?? null;
    const request = this.#cues.want(this.peer.state.phase === "linked", track, this.#now());
    if (request) void this.peer.send(request);
  }
}

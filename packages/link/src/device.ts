import type { OffsetEstimate } from "./clock-offset.js";
import { ClockPinger } from "./clock-pinger.js";
import { type CommandBlock, CommandGate, CommandSender, commandBlock } from "./commands.js";
import { randomId } from "./crypto.js";
import { CueClient, CueServer } from "./cue-server.js";
import type { CueAssembly } from "./cue-transfer.js";
import { type FilmAnchor, FollowerClock, filmTimeAt, publishReason } from "./film-clock.js";
import { COMMAND_TTL_MS } from "./limits.js";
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

export type PlaybackState = Omit<FilmAnchor, "at">;

/**
 * Film time, roles and commands on top of a `LinkPeer`. The app reads `filmTime()` (the
 * source's time when linked, else whatever the follower last knew, going on by itself) and
 * reports its own playback with `observe()` when it is the source.
 */
export class LinkDevice {
  readonly peer: LinkPeer;
  readonly election: SourceElection;
  readonly follower = new FollowerClock();
  readonly #clocks = new ClockPinger();
  readonly #gate = new CommandGate();
  readonly #sender = new CommandSender();
  readonly #cues = new CueServer();
  #published: AnchorMessage | null = null;
  #pending: { anchor: AnchorMessage; from: string } | null = null;
  #applied: AnchorMessage | null = null;
  #caps: Capabilities = NO_CAPABILITIES;
  #track: TrackRef | null = null;
  readonly #cueClient = new CueClient();
  #commandSeq = 0;
  #lastCaps: Capabilities = NO_CAPABILITIES;
  onCommand: (command: CommandMessage) => void = () => undefined;
  onAck: (ack: MessageOf<"ack">) => void = () => undefined;
  onCues: (track: string, result: CueAssembly) => void = () => undefined;
  onSourceChange: () => void = () => undefined;

  constructor(peer: LinkPeer) {
    this.peer = peer;
    this.election = new SourceElection(peer.config.deviceId);
    peer.onMessage = (message, from, session) => this.#onMessage(message, from, session);
    peer.onLive = () => this.#onPeerLive();
    peer.onResync = () => this.#onResync();
  }

  /** Film time to show, or null when nothing is known yet (then the app uses its own). */
  filmTime(): number | null {
    return this.election.isSelf
      ? this.#published && filmTimeAt(this.#published, this.#now())
      : this.follower.now(this.#now());
  }

  /** Offset to the current source (peer − local), when known. */
  sourceOffset(): OffsetEstimate | null {
    const source = this.#sourceId();
    return source ? this.#clocks.estimate(source, this.#now()) : null;
  }

  claimSource(): void {
    const claim = this.election.claim();
    this.#published = null;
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
  observe(state: PlaybackState, caps: Capabilities, track: TrackRef | null): void {
    if (!this.election.isSelf) return;
    const observed = { ...state, at: this.#now() };
    const changedMeta =
      JSON.stringify(caps) !== JSON.stringify(this.#caps) ||
      JSON.stringify(track) !== JSON.stringify(this.#track);
    const reason = publishReason(this.#published, observed);
    if (!reason && !changedMeta) return;
    this.#caps = caps;
    this.#track = track;
    this.#published = {
      t: "anchor",
      term: this.election.term,
      rev: (this.#published?.rev ?? -1) + 1,
      ...observed,
      jump: reason !== null && reason !== "drift" && reason !== "keep-alive",
      caps,
      track,
    };
    void this.peer.send(this.#published);
  }

  /** Remote: returns why the command cannot be sent, or the id it was sent with. */
  command(
    kind: CommandMessage["kind"],
    positionMs?: number,
  ): { blocked: CommandBlock } | { id: string } {
    const source = this.election.status;
    const anchor = this.follower.anchor;
    const caps = source.kind === "peer" && anchor ? this.#lastCaps : NO_CAPABILITIES;
    const offset = this.sourceOffset();
    const blocked = commandBlock(kind, {
      linked: this.peer.state.phase === "linked",
      sourceKnown: source.kind === "peer",
      caps,
      offsetUncertaintyMs: offset?.uncertaintyMs ?? null,
    });
    if (blocked || !offset) return { blocked: blocked ?? "clock-unknown" };
    const id = randomId(this.peer.config.random);
    const base = { t: "cmd", id, seq: this.#commandSeq++, term: this.election.term, kind } as const;
    const issuedAt = this.#now() + offset.offsetMs;
    const pos = positionMs === undefined ? {} : { positionMs };
    const message = { ...base, ...pos, issuedAt, ttlMs: COMMAND_TTL_MS };
    this.#sender.sent(message, this.#now());
    void this.peer.send(message);
    return { id };
  }

  /** Any device that holds the subtitles of `track` serves them to screens that ask. */
  provideCues(track: string, cues: readonly WireCue[]): void {
    this.#cues.provide(track, cues);
  }

  tick(): void {
    this.peer.tick();
    const now = this.#now();
    const before = this.election.status.kind;
    this.election.tick(now);
    if (this.election.status.kind !== before) this.onSourceChange();
    this.#askCues();
    for (const again of this.#sender.due(now)) void this.peer.send(again);
    const last = this.#published;
    if (this.election.isSelf && last) {
      const position = {
        positionMs: filmTimeAt(last, now),
        rate: last.rate,
        playing: last.playing,
      };
      this.observe(position, last.caps, last.track);
    }
    this.#maybePing(now);
  }

  #now(): number {
    return this.peer.config.now();
  }

  #sourceId(): string | null {
    const s = this.election.status;
    return s.kind === "peer" || s.kind === "lost" ? s.claim.deviceId : null;
  }

  #onResync(): void {
    this.#clocks.reset();
    this.#sender.forget();
    this.#cueClient.retrySoon();
  }

  #onPeerLive(): void {
    this.#clocks.burst(this.#now());
    this.#cueClient.retrySoon();
    if (this.election.isSelf) {
      void this.peer.send({ t: "claim", term: this.election.term });
      if (this.#published) void this.peer.send(this.#published);
    }
  }

  #maybePing(now: number): void {
    if (this.election.isSelf) return;
    const source = this.#sourceId();
    const targets = source ? [source] : this.peer.peers.list().map((p) => p.deviceId);
    const newId = () => randomId(this.peer.config.random);
    for (const ping of this.#clocks.due(now, targets, newId)) void this.peer.send(ping);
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
      case "pong":
        this.#onPong(message, from, now);
        return;
      case "claim":
        this.#onClaim(from, message.term, now);
        return;
      case "release":
        this.election.released({ deviceId: from, term: message.term }, now);
        this.onSourceChange();
        return;
      case "anchor":
        this.#onClaim(from, message.term, now);
        if (this.#isNewer(message, from)) {
          this.#pending = { anchor: message, from };
          this.#applyPending();
        }
        return;
      case "cmd":
        this.#onCommandMessage(message, session, now);
        return;
      case "ack":
        // Acks are broadcast and a resent command is acked again: report ours, once.
        if (this.#sender.acked(message.id)) this.onAck(message);
        return;
      case "cues?":
        this.#cues.request(message, from, now, (m) => void this.peer.send(m));
        return;
      case "cues":
        this.#onCuesChunk(message);
        return;
      default:
        return;
    }
  }

  /** Only the elected source's anchors count, and a late (reordered) one never undoes a newer. */
  #isNewer(anchor: AnchorMessage, from: string): boolean {
    if (this.#sourceId() !== from || this.election.term !== anchor.term) return false;
    const last = this.#pending;
    return (
      !last ||
      last.from !== from ||
      last.anchor.term !== anchor.term ||
      anchor.rev > last.anchor.rev
    );
  }

  #onClaim(from: string, term: number, now: number): void {
    const before = this.#sourceId();
    const lostSelf = this.election.heard({ deviceId: from, term }, now);
    if (lostSelf || before !== this.#sourceId()) this.onSourceChange();
    // A rival that lost may not have heard our claim (lost frame): say it again, once per claim.
    if (this.election.isSelf) void this.peer.send({ t: "claim", term: this.election.term });
  }

  #onPong(message: MessageOf<"pong">, from: string, now: number): void {
    const accepted = this.#clocks.pong(message, from, this.peer.config.deviceId, now);
    if (accepted && from === this.#sourceId()) this.#applyPending();
  }

  #applyPending(): void {
    const pending = this.#pending;
    const offset = pending && this.#clocks.estimate(pending.from, this.#now());
    if (!pending || !offset) return;
    const { anchor } = pending;
    this.#lastCaps = anchor.caps;
    // A seek snaps once; the same anchor re-applied with a better offset only glides.
    const fresh = this.#applied !== anchor;
    this.#applied = anchor;
    this.follower.update(anchor, offset.offsetMs, this.#now(), fresh && anchor.jump);
    this.#askCues();
  }

  #onCommandMessage(message: CommandMessage, session: string, now: number): void {
    // Commands are broadcast in the room; only the source answers them.
    if (!this.election.isSelf) return;
    const verdict = this.#gate.check(message, session, {
      isSource: this.election.isSelf,
      term: this.election.term,
      caps: this.#caps,
      sourceNow: now,
    });
    if (verdict.ok && verdict.apply) this.onCommand(message);
    const reason = verdict.ok ? {} : { reason: verdict.reason };
    void this.peer.send({ t: "ack", id: message.id, ok: verdict.ok, ...reason });
  }

  #onCuesChunk(message: MessageOf<"cues">): void {
    const result = this.#cueClient.chunk(message);
    if (result) this.onCues(message.track, result);
  }

  #askCues(): void {
    if (this.peer.state.phase !== "linked") return;
    const track = this.#applied?.track?.id ?? null;
    const request = this.#cueClient.want(track, this.#now());
    if (request) void this.peer.send(request);
  }
}

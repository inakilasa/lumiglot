// Polls one Jellyfin session and turns it into film time and command results (ADR-0017 §5–6).
import type { JellyfinApi } from "./api";
import { JellyfinError } from "./api";
import {
  type Anchor,
  bestOffset,
  filmTimeAt,
  nextPollDelay,
  type ServerOffset,
  SessionFollower,
  type TimeSample,
} from "./film-time";
import { ModeOnTv } from "./mode-on-tv";
import type { ScreenMode } from "./protocol";
import { type PlayingSession, playingSessions } from "./sessions";

export type CommandKind = "play" | "pause" | "seek";
export type FollowStatus = "starting" | "following" | "ended" | "trouble" | "signed-out";

export interface FollowView {
  status: FollowStatus;
  session: PlayingSession | null;
  anchor: Anchor | null;
  /** Commands this session showed it ignores: not offered again. */
  refused: readonly CommandKind[];
  notice: "unconfirmed" | "refused" | "failed" | null;
  pending: CommandKind | null;
}

export interface LoopDeps {
  now: () => number;
  visible: () => boolean;
  onChange: (view: FollowView) => void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

const OFFSET_EVERY_MS = 10 * 60_000;
/** After a failed time request, try again a minute later (not at every poll). */
const OFFSET_RETRY_MS = 60_000;
const CONFIRM_WITHIN_MS = 5000;
const SEEK_TOLERANCE_MS = 3000;
const SOON_MS = 700;
const COMMAND = { play: "Unpause", pause: "Pause", seek: "Seek" } as const;

export function commandCaps(view: FollowView): Record<CommandKind, boolean> {
  const s = view.session;
  const ok = (kind: CommandKind) => Boolean(s?.controllable) && !view.refused.includes(kind);
  return { play: ok("play"), pause: ok("pause"), seek: ok("seek") && Boolean(s?.canSeek) };
}

/** A late report shows the film already past the target: by at most the time since the command. */
function seekLanded(anchor: Anchor, targetMs: number, sentAt: number, now: number): boolean {
  const past = filmTimeAt(anchor, now) - targetMs;
  return past >= -SEEK_TOLERANCE_MS && past <= now - sentAt + SEEK_TOLERANCE_MS;
}

export class FollowLoop {
  #view: FollowView = {
    status: "starting",
    session: null,
    anchor: null,
    refused: [],
    notice: null,
    pending: null,
  };
  readonly #follower: SessionFollower;
  readonly #modeOnTv: ModeOnTv;
  #offset: ServerOffset | null = null;
  #offsetAt = -Infinity;
  #failures = 0;
  #latency = 0;
  #timer: unknown = null;
  #stopped = false;
  #busy = false;
  #pending: { kind: CommandKind; targetMs?: number; sentAt: number } | null = null;
  /** Unconfirmed commands per kind: a slow client gets a second chance before "refused". */
  readonly #misses = new Map<CommandKind, number>();

  constructor(
    private readonly api: JellyfinApi,
    private readonly userId: string,
    sessionId: string,
    private readonly deps: LoopDeps,
  ) {
    this.#follower = new SessionFollower(sessionId);
    this.#modeOnTv = new ModeOnTv(api, sessionId);
  }

  get view(): FollowView {
    return this.#view;
  }

  start(): void {
    this.#stopped = false;
    this.#schedule(0);
  }

  stop(): void {
    this.#stopped = true;
    if (this.#timer !== null) (this.deps.clearTimer ?? clearTimeout)(this.#timer as never);
    this.#timer = null;
  }

  /** The page became visible again, or the user asked to look again. */
  wake(): void {
    if (this.#view.status === "ended" || this.#view.status === "signed-out")
      this.#update({ status: "starting" });
    this.#schedule(0);
  }

  /** The subtitle mode chosen on this phone, for the TV too. Null: this phone shows no film. */
  setMode(mode: ScreenMode | null): void {
    this.#modeOnTv.choose(mode);
  }

  async command(kind: CommandKind, positionMs?: number): Promise<boolean> {
    const session = this.#view.session;
    if (!session || !commandCaps(this.#view)[kind]) {
      this.#update({ notice: "refused" });
      return false;
    }
    const ticks = kind === "seek" ? Math.max(0, Math.round(positionMs ?? 0)) * 10_000 : undefined;
    try {
      await this.api.command(session.id, COMMAND[kind], ticks);
    } catch {
      this.#update({ notice: "failed" });
      return false;
    }
    this.#pending = {
      kind,
      sentAt: this.deps.now(),
      ...(kind === "seek" ? { targetMs: positionMs ?? 0 } : {}),
    };
    this.#update({ pending: kind, notice: null });
    this.#schedule(SOON_MS);
    return true;
  }

  #schedule(ms: number): void {
    if (this.#stopped) return;
    if (this.#timer !== null) (this.deps.clearTimer ?? clearTimeout)(this.#timer as never);
    this.#timer = (this.deps.setTimer ?? setTimeout)(() => {
      this.#timer = null;
      void this.#tick();
    }, ms);
  }

  async #tick(): Promise<void> {
    if (this.#stopped || this.#busy) return;
    this.#busy = true;
    try {
      await this.#poll();
    } finally {
      this.#busy = false;
    }
    const { status, anchor } = this.#view;
    if (status === "ended" || status === "signed-out") return;
    const playing = Boolean(anchor && !anchor.paused);
    const delay = nextPollDelay({
      playing,
      visible: this.deps.visible(),
      failures: this.#failures,
      lastLatencyMs: this.#latency,
    });
    // A command waits for the session to show it: look again soon.
    this.#schedule(this.#pending ? Math.min(delay, 2 * SOON_MS) : delay);
  }

  async #poll(): Promise<void> {
    await this.#refreshOffset();
    const sentAt = this.deps.now();
    let sessions: PlayingSession[];
    try {
      sessions = playingSessions(await this.api.sessions(), this.userId);
    } catch (error) {
      this.#failures += 1;
      const signedOut = error instanceof JellyfinError && error.problem === "unauthorized";
      this.#update({ status: signedOut ? "signed-out" : "trouble" });
      return;
    }
    const receivedAt = this.deps.now();
    this.#failures = 0;
    this.#latency = receivedAt - sentAt;
    const event = this.#follower.observe(sessions, receivedAt, this.#offset);
    if (event === "gone") {
      this.#update({ status: "ended", session: null, pending: null });
      return;
    }
    const playing = sessions.find((s) => s.id === this.#follower.sessionId);
    const session = playing ?? this.#view.session;
    this.#update({ status: "following", session, anchor: this.#follower.anchor });
    if (playing) void this.#modeOnTv.playing();
    this.#checkPending(receivedAt);
  }

  async #refreshOffset(): Promise<void> {
    if (this.deps.now() - this.#offsetAt < OFFSET_EVERY_MS) return;
    const startedAt = this.deps.now();
    const samples: TimeSample[] = [];
    for (let i = 0; i < 3; i += 1) {
      try {
        samples.push(await this.api.timeSample(this.deps.now));
      } catch {
        break;
      }
    }
    const found = bestOffset(samples);
    this.#offset = found ?? this.#offset;
    this.#offsetAt = found ? startedAt : startedAt - OFFSET_EVERY_MS + OFFSET_RETRY_MS;
  }

  #checkPending(now: number): void {
    const pending = this.#pending;
    const anchor = this.#follower.anchor;
    if (!pending || !anchor) return;
    const done =
      pending.kind === "pause"
        ? anchor.paused
        : pending.kind === "play"
          ? !anchor.paused
          : seekLanded(anchor, pending.targetMs ?? 0, pending.sentAt, now);
    if (done) {
      this.#pending = null;
      this.#misses.delete(pending.kind);
      this.#update({ pending: null });
    } else if (now - pending.sentAt > CONFIRM_WITHIN_MS) {
      this.#pending = null;
      const misses = (this.#misses.get(pending.kind) ?? 0) + 1;
      this.#misses.set(pending.kind, misses);
      if (misses < 2) this.#update({ pending: null, notice: "unconfirmed" });
      else {
        const refused = [...this.#view.refused, pending.kind];
        this.#update({ pending: null, notice: "refused", refused });
      }
    }
  }

  #update(patch: Partial<FollowView>): void {
    // A stopped loop (another session, disconnected) never writes over the next one's view.
    if (this.#stopped) return;
    this.#view = { ...this.#view, ...patch };
    this.deps.onChange(this.#view);
  }
}

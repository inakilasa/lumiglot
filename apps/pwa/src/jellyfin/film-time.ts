// Film time from a Jellyfin session (ADR-0017 §5): server clock offset, anchors, polling pace.
import type { PlayingSession } from "./sessions";

export interface TimeSample {
  /** Local clock when the request left and its answer arrived. */
  sentAt: number;
  receivedAt: number;
  /** Server clock when it received and answered. */
  serverIn: number;
  serverOut: number;
}

export interface ServerOffset {
  /** server time = local time + offsetMs */
  offsetMs: number;
  /** At most half the best round trip. */
  errorMs: number;
}

/** NTP-style: the sample with the shortest round trip wins. */
export function bestOffset(samples: readonly TimeSample[]): ServerOffset | null {
  let best: ServerOffset | null = null;
  for (const s of samples) {
    const roundTrip = s.receivedAt - s.sentAt - (s.serverOut - s.serverIn);
    if (roundTrip < 0 || roundTrip > 10_000) continue;
    const offsetMs = (s.serverIn - s.sentAt + (s.serverOut - s.receivedAt)) / 2;
    if (!best || roundTrip / 2 < best.errorMs) best = { offsetMs, errorMs: roundTrip / 2 };
  }
  return best;
}

export interface Anchor {
  itemId: string;
  positionMs: number;
  paused: boolean;
  /** Local clock at which the position was true. */
  atMs: number;
}

export function filmTimeAt(anchor: Anchor, localNow: number): number {
  return anchor.paused
    ? anchor.positionMs
    : anchor.positionMs + Math.max(0, localNow - anchor.atMs);
}

export type FollowEvent = "first" | "changed" | "item" | "same" | "missing" | "gone";

/**
 * Follows one session across polls. A new anchor only when the server says something new
 * (position, pause, report time or item); its time is the client's report time when that changed
 * with it, else the reply's arrival (less precise).
 */
export class SessionFollower {
  anchor: Anchor | null = null;
  #lastKey = "";
  #lastCheckIn: number | null = null;
  #missing = 0;

  constructor(readonly sessionId: string) {}

  observe(
    sessions: readonly PlayingSession[],
    receivedAt: number,
    offset: ServerOffset | null,
  ): FollowEvent {
    const session = sessions.find((s) => s.id === this.sessionId);
    if (!session) {
      this.#missing += 1;
      return this.#missing >= 2 ? "gone" : "missing";
    }
    this.#missing = 0;
    const key = `${session.item.id}|${session.positionMs}|${session.paused}|${session.checkInMs}`;
    if (key === this.#lastKey && this.anchor) return "same";
    const checkInMoved = session.checkInMs !== null && session.checkInMs !== this.#lastCheckIn;
    const reported =
      checkInMoved && offset && session.checkInMs !== null
        ? session.checkInMs - offset.offsetMs
        : receivedAt;
    const previous = this.anchor;
    this.anchor = {
      itemId: session.item.id,
      positionMs: session.positionMs,
      paused: session.paused,
      atMs: Math.min(reported, receivedAt),
    };
    this.#lastKey = key;
    this.#lastCheckIn = session.checkInMs;
    if (!previous) return "first";
    return previous.itemId === session.item.id ? "changed" : "item";
  }
}

export interface PaceInput {
  playing: boolean;
  visible: boolean;
  failures: number;
  lastLatencyMs: number;
}

const BACKOFF_MS = [4000, 8000, 16_000, 30_000, 60_000];

/** How long to wait before the next poll. */
export function nextPollDelay({ playing, visible, failures, lastLatencyMs }: PaceInput): number {
  if (failures > 0) return BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1] ?? 60_000;
  const base = !visible ? 15_000 : playing ? 2000 : 5000;
  return Math.max(base, Math.min(60_000, 3 * lastLatencyMs));
}

/** The player's clock moves only when it is this far off (never shivers). */
export const CORRECTION_MS = 300;

export function needsCorrection(
  clockMs: number,
  targetMs: number,
  clockRunning: boolean,
  playing: boolean,
): boolean {
  return clockRunning !== playing || Math.abs(clockMs - targetMs) > CORRECTION_MS;
}

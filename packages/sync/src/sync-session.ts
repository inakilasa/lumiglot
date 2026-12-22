import type { Cue } from "@lumiglot/core";
import type { SyncProbe } from "./engine-types";
import type { FollowEvent } from "./follow-types";
import type { RejectedPosition } from "./rejection";
import type { SyncEngine } from "./sync-engine";

/** How often the mic is used while following: normal, or battery saver (fewer, later re-checks). */
export interface ListenIntervals {
  checkEveryMs: number;
  windowMs: number;
  pauseCheckEveryMs: number;
}

export const NORMAL_INTERVALS: ListenIntervals = {
  checkEveryMs: 30_000,
  windowMs: 30_000,
  pauseCheckEveryMs: 5_000,
};

/** Re-check every 90 s (the window stays 30 s, so checks never share audio). */
export const SAVER_INTERVALS: ListenIntervals = {
  checkEveryMs: 90_000,
  windowMs: 30_000,
  pauseCheckEveryMs: 15_000,
};

export const listenIntervals = (batterySaver: boolean): ListenIntervals =>
  batterySaver ? SAVER_INTERVALS : NORMAL_INTERVALS;

export type SyncStopReason =
  /** The user (or the app: screen locked, tab hidden, unmount) aborted. */
  | "aborted"
  /** `locate` heard the audio out or ran out of its budget without a lock. */
  | "not-found"
  /** The film stayed paused for `idleStopMs`: nobody is watching, release the mic. */
  | "idle"
  | "audio-ended"
  /** The audio source failed (permission denied, no microphone): see `error`. */
  | "error";

/** What the UI shows and applies; `clock` is the film time the phone's clock should take. */
export type SyncSessionEvent =
  | { kind: "locating" }
  | { kind: "locked"; via: "envelope" | "asr"; mediaTimeMs: number }
  | { kind: "clock"; mediaTimeMs: number; running: boolean }
  | { kind: "lost" }
  | { kind: "stopped"; reason: SyncStopReason; error?: unknown };

export interface SyncSessionOptions {
  engine: SyncEngine;
  cues: readonly Cue[];
  /** Language of the film audio (BCP 47). */
  language: string;
  signal: AbortSignal;
  onEvent: (event: SyncSessionEvent) => void;
  batterySaver?: boolean;
  /** Give up locating after this much listening (ms). Default 3 min. */
  locateBudgetMs?: number;
  /** Stop after the film has been paused this long (ms). Default 10 min. */
  idleStopMs?: number;
  /** Must be the same clock as the engine's `SyncPorts.clock`. Default `performance.now`. */
  now?: () => number;
  /** Diagnostics observer of the locate phase, plus follow relocations (M7b-T3, T5). */
  probe?: SyncProbe;
  /** "Identify again" (M7b-T5): the position the learner rejected, on the `now` clock. */
  rejected?: RejectedPosition;
}

const CLOCK_EVENTS = new Set(["corrected", "relocated", "rate", "unpaused", "resumed"]);

/**
 * Locate, then follow, until stopped. Resolves with why it stopped (it never rejects: a failing
 * microphone is the `error` reason). The mic is open only while `locate`/`follow` run and is
 * released on every exit; `signal` aborting is the stop button.
 */
export async function runSyncSession(options: SyncSessionOptions): Promise<SyncStopReason> {
  const { signal, onEvent } = options;
  const inner = new AbortController();
  const abort = () => inner.abort();
  signal.addEventListener("abort", abort, { once: true });
  let reason: SyncStopReason = "aborted";
  let error: unknown;
  try {
    reason = await locateThenFollow(options, inner);
  } catch (caught) {
    if (!(signal.aborted || inner.signal.aborted)) {
      reason = "error";
      error = caught;
    }
  } finally {
    signal.removeEventListener("abort", abort);
    inner.abort();
  }
  onEvent(error === undefined ? { kind: "stopped", reason } : { kind: "stopped", reason, error });
  return reason;
}

async function locateThenFollow(
  o: SyncSessionOptions,
  inner: AbortController,
): Promise<SyncStopReason> {
  const now = o.now ?? (() => performance.now());
  o.onEvent({ kind: "locating" });
  const found = await o.engine.locate(o.cues, {
    language: o.language,
    signal: inner.signal,
    budgetMs: o.locateBudgetMs ?? 180_000,
    ...(o.probe ? { probe: o.probe } : {}),
    ...(o.rejected ? { rejected: o.rejected } : {}),
  });
  if (found.kind === "undecided") return found.reason === "ended" ? "audio-ended" : "not-found";
  o.onEvent({ kind: "locked", via: found.via, mediaTimeMs: found.mediaTimeMs });
  o.onEvent({ kind: "clock", mediaTimeMs: found.mediaTimeMs, running: true });

  const idle = new IdleStop(o.idleStopMs ?? 600_000, () => inner.abort());
  const intervals = listenIntervals(o.batterySaver === true);
  const session = o.engine.follow(o.cues, {
    lock: { mediaTimeMs: found.mediaTimeMs, atMs: now() },
    signal: inner.signal,
    language: o.language,
    ...intervals,
    onEvent: (event) => {
      if (event.kind === "relocated") {
        const { via, offsetMs, mediaTimeMs } = event;
        o.probe?.({ kind: "relocated", via, offsetMs, mediaTimeMs });
      }
      relay(event, o.onEvent, idle);
    },
  });
  try {
    const end = await session.done;
    if (idle.fired) return "idle";
    return end.reason === "ended" ? "audio-ended" : "aborted";
  } finally {
    idle.cancel();
  }
}

function relay(
  event: FollowEvent,
  onEvent: (event: SyncSessionEvent) => void,
  idle: IdleStop,
): void {
  if (event.kind === "paused") {
    idle.start();
    onEvent({ kind: "clock", mediaTimeMs: event.mediaTimeMs, running: false });
  } else if (CLOCK_EVENTS.has(event.kind) && "mediaTimeMs" in event) {
    if (event.kind === "resumed" || event.kind === "unpaused") idle.cancel();
    onEvent({ kind: "clock", mediaTimeMs: event.mediaTimeMs, running: true });
  } else if (event.kind === "lost") {
    onEvent({ kind: "lost" });
  }
}

/** Stops the session once the film has been paused for `afterMs`. */
export class IdleStop {
  fired = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly afterMs: number,
    private readonly stop: () => void,
  ) {}

  start(): void {
    this.cancel();
    this.timer = setTimeout(() => {
      this.fired = true;
      this.stop();
    }, this.afterMs);
  }

  cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}

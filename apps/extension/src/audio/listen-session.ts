// One "find the offset by listening" run in the page (M8-T4). The offscreen document hears the tab and
// sends only speech-activity values (never sound); here they are laid on the video's own clock and
// matched against the learner's file. Stops itself on a lock, at the time limit, after a long pause,
// or when the video turns out to be protected. A weak match never moves the subtitles.
import { ActivityRun, searchTabOffset, type TabOffsetPeak } from "@lumiglot/sync";
import type { OwnTrack } from "../own/own-track";
import type { OwnTimeMap } from "../shared/own-subs";
import { type ClockWait, VideoClock, type VideoState } from "./video-clock";

export const LISTEN_LIMITS = {
  frameMs: 20,
  /** Gives up (keeps the old offset) after this much listening. */
  maxListenMs: 150_000,
  /** Stops after the video stayed paused this long. */
  maxPauseMs: 60_000,
} as const;

export type ListenEnd =
  "locked" | "notFound" | "paused" | "protected" | "frames" | "stopped" | "lost";

export interface ListenStatus {
  phase: "listening" | "found" | "notFound" | "ended";
  /** Usable audio heard in the current stretch (ms). */
  heardMs: number;
  waiting: ClockWait;
  /** Set when found: the new map. */
  map?: OwnTimeMap;
  end?: ListenEnd;
}

export interface ListenDeps {
  own: OwnTrack;
  video(): VideoState | null;
  isProtected(): boolean;
  now(): number;
  /** Asks the background to stop the capture (and close the offscreen document). */
  stop(reason: ListenEnd): void;
  changed(status: ListenStatus): void;
  /** The new map and its lock point, to keep with the file. */
  saveMap(map: OwnTimeMap): void;
}

export class ListenSession {
  private readonly clock = new VideoClock();
  private readonly run = new ActivityRun(LISTEN_LIMITS.frameMs);
  private readonly startedAt: number;
  private previous: TabOffsetPeak | undefined;
  private nextCheckMs = 0;
  private pausedSince: number | null = null;
  private status: ListenStatus = { phase: "listening", heardMs: 0, waiting: null };

  constructor(private readonly deps: ListenDeps) {
    this.startedAt = deps.now();
    this.tick();
  }

  get current(): ListenStatus {
    return this.status;
  }

  /** A few times a second: sample the video clock and check the stop rules. */
  tick(): void {
    if (this.status.phase !== "listening") return;
    const now = this.deps.now();
    const video = this.deps.video();
    if (this.deps.isProtected()) {
      this.finish("ended", "protected");
      return;
    }
    if (!video) {
      this.finish("ended", "lost");
      return;
    }
    this.clock.sample(now, video);
    this.pausedSince = this.clock.waiting === "paused" ? (this.pausedSince ?? now) : null;
    if (this.pausedSince !== null && now - this.pausedSince >= LISTEN_LIMITS.maxPauseMs) {
      this.finish("ended", "paused");
      return;
    }
    if (now - this.startedAt >= LISTEN_LIMITS.maxListenMs) {
      this.finish("notFound", "notFound");
      return;
    }
    this.update({ waiting: this.clock.waiting });
  }

  /** Activity values from the offscreen document; the last one ended at `endWallMs`. */
  frames(endWallMs: number, values: readonly number[]): void {
    if (this.status.phase !== "listening") return;
    const step = LISTEN_LIMITS.frameMs;
    const before = this.run.generation;
    values.forEach((value, i) => {
      const startWall = endWallMs - (values.length - i) * step;
      this.run.push(this.clock.toVideo(startWall), value);
    });
    if (this.run.generation !== before) {
      this.previous = undefined; // a seek: a new stretch, checkpoints from the start
      this.nextCheckMs = 0;
    }
    this.update({ heardMs: this.run.totalMs });
    if (this.run.totalMs >= this.nextCheckMs) this.check();
  }

  /** Stopped from outside (the stop button, the tab closing): nothing changes. */
  end(reason: ListenEnd): void {
    if (this.status.phase === "listening") this.finish("ended", reason, false);
  }

  private check(): void {
    const cues = this.deps.own.current?.cues;
    if (!cues) {
      this.finish("ended", "lost");
      return;
    }
    const inUse = this.deps.own.map.scale;
    const scales = [inUse, ...[1, 25 / 23.976, 23.976 / 25].filter((s) => s !== inUse)];
    const { decision, peak } = searchTabOffset(
      { startMs: this.run.startMs, activity: this.run.activity(), heardMs: this.run.totalMs },
      cues,
      this.previous,
      { scales },
    );
    this.previous = peak;
    if (decision.kind === "listen") {
      this.nextCheckMs = decision.nextCheckMs;
      return;
    }
    const at = this.run.startMs + this.run.heardMs;
    const map = this.deps.own.applyLock(decision.map, at);
    this.deps.saveMap(map);
    this.update({ map });
    this.finish("found", "locked");
  }

  private finish(phase: ListenStatus["phase"], end: ListenEnd, tell = true): void {
    this.update({ phase, end });
    if (tell) this.deps.stop(end);
  }

  private update(patch: Partial<ListenStatus>): void {
    const next = { ...this.status, ...patch };
    if (JSON.stringify(next) === JSON.stringify(this.status)) return;
    this.status = next;
    this.deps.changed(next);
  }
}

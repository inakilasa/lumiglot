// The page script's side of the own file and of listening (M8-T4): loads the file the background
// keeps for this tab, answers the popup's offset controls, and runs a listening session when the
// background says the capture started. Only the extension's own pages reach `handle`.
import { browser } from "wxt/browser";
import { type ListenEnd, ListenSession, type ListenStatus } from "../audio/listen-session";
import { ProtectedWatch } from "../audio/protected";
import { OwnTrack } from "../own/own-track";
import {
  type OwnControl,
  type OwnLinesReply,
  type OwnStatus,
  ownControlSchema,
  type ToPage,
  toPageSchema,
} from "../shared/audio-messages";
import { ownRecordSchema } from "../shared/own-subs";
import { z } from "../shared/zod";

const TICK_MS = 250;
/** How long "found" / "not found" stays in the box. */
const RESULT_MS = 8_000;

export interface OwnWiringDeps {
  doc: Document;
  /** The video the box follows, if it is a real <video>. */
  video(): HTMLVideoElement | null;
  /** Shows (or clears) the listening line in the box. */
  showListen(status: ListenStatus | null): void;
}

export class OwnWiring {
  readonly own = new OwnTrack();
  private readonly guard: ProtectedWatch;
  private listening: ListenSession | null = null;
  private timer: number | undefined;
  private resultTimer: number | undefined;
  private lastStatus: ListenStatus | null = null;

  constructor(private readonly deps: OwnWiringDeps) {
    this.guard = new ProtectedWatch(deps.doc);
    void this.load();
  }

  isProtected(): boolean {
    return this.guard.isProtected(this.deps.video());
  }

  status(): OwnStatus {
    const record = this.own.current;
    const s = this.lastStatus;
    return {
      own: record ? { name: record.name, map: record.map } : null,
      hasVideo: this.deps.video() !== null,
      protectedVideo: this.isProtected(),
      listen: s
        ? {
            phase: s.phase,
            heardMs: s.heardMs,
            waiting: s.waiting,
            ...(s.end ? { end: s.end } : {}),
          }
        : null,
    };
  }

  /** A message from the popup or the background; false = not one of these. */
  handle(raw: unknown, respond: (reply: unknown) => void): boolean {
    const control = ownControlSchema.safeParse(raw);
    if (control.success) {
      respond(this.control(control.data));
      return true;
    }
    const message = toPageSchema.safeParse(raw);
    if (!message.success) return false;
    respond(this.fromBackground(message.data));
    return true;
  }

  dispose(): void {
    this.endListening("stopped", true);
    this.guard.dispose();
  }

  private async load(): Promise<void> {
    const reply = z
      .object({ record: ownRecordSchema.nullable() })
      .safeParse(await browser.runtime.sendMessage({ type: "own-get" }).catch(() => null));
    const record = reply.success ? reply.data.record : null;
    if (!record) this.endListening("stopped", true);
    this.own.set(record);
  }

  private control(message: OwnControl): OwnStatus | OwnLinesReply {
    const now = this.videoMs();
    if (message.type === "own-lines") {
      const { lines, next } = this.own.linesAround(now ?? 0);
      return { lines: lines.map(({ id, text }) => ({ id, text })), next };
    }
    if (message.type === "own-nudge") this.own.nudge(message.deltaMs);
    else if (now !== null) this.own.lineNow(message.id, now);
    this.save();
    return this.status();
  }

  private fromBackground(message: ToPage): unknown {
    switch (message.type) {
      case "own-changed":
        void this.load();
        return { ok: true };
      case "listen-begin":
        return this.beginListening();
      case "listen-frames":
        if (this.listening?.current.phase !== "listening") return { ok: false };
        this.listening.frames(message.endWallMs, message.values);
        return { ok: true };
      case "listen-ended":
        this.endListening(message.reason, false);
        return { ok: true };
    }
  }

  private beginListening(): { ok: boolean; problem?: "noFile" | "protected" | "noVideo" } {
    if (!this.own.current) return { ok: false, problem: "noFile" };
    if (this.isProtected()) return { ok: false, problem: "protected" };
    const video = this.deps.video();
    if (!video) return { ok: false, problem: "noVideo" };
    this.endListening("stopped", false);
    const win = this.deps.doc.defaultView ?? window;
    this.listening = new ListenSession({
      own: this.own,
      video: () => this.deps.video(),
      isProtected: () => this.isProtected(),
      now: () => Date.now(), // same clock as the offscreen document's frames
      stop: (reason) => this.askStop(reason),
      changed: (status) => this.show(status),
      saveMap: () => this.save(),
    });
    this.timer = win.setInterval(() => this.listening?.tick(), TICK_MS);
    return { ok: true };
  }

  /** The box's stop button. */
  stopPressed(): void {
    this.listening?.end("stopped");
    this.askStop("stopped");
  }

  private askStop(reason: ListenEnd): void {
    void browser.runtime.sendMessage({ type: "listen-stop", reason }).catch(() => undefined);
  }

  private endListening(reason: ListenEnd, silent: boolean): void {
    const win = this.deps.doc.defaultView ?? window;
    win.clearInterval(this.timer);
    this.timer = undefined;
    this.listening?.end(reason);
    this.listening = null;
    if (silent) this.show(null);
  }

  private show(status: ListenStatus | null): void {
    const win = this.deps.doc.defaultView ?? window;
    win.clearTimeout(this.resultTimer);
    this.lastStatus = status;
    this.deps.showListen(status);
    if (status && status.phase !== "listening") {
      if (this.listening && this.listening.current.phase !== "listening")
        this.endListening(status.end ?? "stopped", false);
      this.resultTimer = win.setTimeout(() => this.deps.showListen(null), RESULT_MS);
    }
  }

  private videoMs(): number | null {
    const video = this.deps.video();
    return video ? Math.round(video.currentTime * 1000) : null;
  }

  private save(): void {
    const record = this.own.current;
    if (!record) return;
    void browser.runtime
      .sendMessage({ type: "own-map", map: record.map, lastLock: record.lastLock })
      .catch(() => undefined);
  }
}

// The page script that holds the box feeds the shared tab's player to the background (M8-T5a): the
// time, rate, play state, what the adapter can really do, and the subtitles in use. It applies the
// phone's commands to this video only. Nothing runs while the tab is not shared.

import { type FeedTrack, toFeedSchema } from "../link/feed-messages";
import { wireLines } from "../link/track-wire";
import type { AdapterSession } from "../services/adapter";

const STATE_EVERY_MS = 1_000;
/** The feed's limit (48 h): a live stream with a huge clock still reports, clamped. */
const MAX_FILM_MS = 48 * 3_600_000;
const VIDEO_EVENTS = ["play", "pause", "seeked", "ratechange", "loadedmetadata"] as const;

type Send = (message: unknown) => Promise<unknown>;

export interface LinkFeed {
  /** A message from the background (the caller checked it comes from this extension). */
  handle(raw: unknown, respond: (reply: unknown) => void): boolean;
  dispose(): void;
}

const isOn = (reply: unknown) =>
  typeof reply === "object" && reply !== null && (reply as { on?: unknown }).on === true;

function videoOf(session: AdapterSession): HTMLVideoElement | null {
  const element = session.videoElement();
  return element?.localName === "video" ? (element as HTMLVideoElement) : null;
}

/** A seek from the phone never leaves the film. */
export function clampSeek(positionMs: number, durationSeconds: number | undefined): number {
  const end =
    durationSeconds !== undefined && Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds * 1_000
      : Number.POSITIVE_INFINITY;
  return Math.min(Math.max(0, positionMs), end);
}

export function createLinkFeed(session: AdapterSession, send: Send): LinkFeed {
  let on = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let video: HTMLVideoElement | null = null;
  let sentTrack: { cues: unknown; native: unknown; lang: string; title: string } | null = null;

  // The background answers every report: a frame or tab that is no longer the shared one stops.
  const heard = (reply: unknown) => {
    if (on && !isOn(reply)) setOn(false);
  };

  const sendState = () => {
    const positionMs = session.timeMs();
    if (!on || positionMs === null) return;
    const rate = Math.min(4, Math.max(0.25, videoOf(session)?.playbackRate || 1));
    const { pause, seek } = session.capabilities;
    void send({
      type: "link-state",
      positionMs: Math.min(MAX_FILM_MS, Math.max(0, positionMs)),
      sampledAt: Date.now(),
      rate,
      playing: session.playing(),
      caps: { play: pause, pause, seek },
    }).then(heard, () => undefined);
  };

  const sendTrack = (force: boolean) => {
    const cues = session.cues();
    const native = session.nativeCues?.() ?? [];
    const now = {
      cues,
      native,
      lang: session.language(),
      title: (session.title() ?? "").slice(0, 200),
    };
    const same =
      sentTrack !== null &&
      sentTrack.cues === now.cues &&
      sentTrack.native === now.native &&
      sentTrack.lang === now.lang &&
      sentTrack.title === now.title;
    if (!on || (same && !force)) return;
    sentTrack = now;
    const message: FeedTrack = {
      type: "link-track",
      title: now.title,
      lang: now.lang.slice(0, 16),
      cues: wireLines(cues, native),
    };
    void send(message).then(heard, () => undefined);
  };

  const watchVideo = () => {
    const next = on ? videoOf(session) : null;
    if (next === video) return;
    for (const name of VIDEO_EVENTS) video?.removeEventListener(name, sendState);
    video = next;
    for (const name of VIDEO_EVENTS) video?.addEventListener(name, sendState);
  };

  const unsubscribe = session.onChange(() => {
    watchVideo();
    sendTrack(false);
    sendState();
  });

  const setOn = (next: boolean) => {
    on = next;
    if (timer !== null) clearInterval(timer);
    timer = null;
    watchVideo();
    if (!on) return;
    timer = setInterval(() => {
      watchVideo();
      sendTrack(false);
      sendState();
    }, STATE_EVERY_MS);
    sendTrack(true);
    sendState();
  };

  const apply = (kind: "play" | "pause" | "seek", positionMs: number | undefined) => {
    const { pause } = session.capabilities; // checked by the link too; again here
    if (kind === "play" && pause) session.play();
    else if (kind === "pause" && pause) session.pause();
    else if (positionMs !== undefined && session.capabilities.seek)
      session.seek(clampSeek(positionMs, videoOf(session)?.duration));
    sendState();
  };

  void send({ type: "link-feed-hello" }).then(
    (reply) => setOn(isOn(reply)),
    () => undefined,
  );

  return {
    handle(raw, respond) {
      const message = toFeedSchema.safeParse(raw);
      if (!message.success) return false;
      if (message.data.type === "link-share") setOn(message.data.on);
      else if (on) apply(message.data.kind, message.data.positionMs);
      respond({ ok: true });
      return true;
    },
    dispose() {
      setOn(false);
      unsubscribe();
    },
  };
}

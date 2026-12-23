// Follows the YouTube page for the adapter: which video is open, where the player is, whether an ad or a
// live stream is on, and feeds the caption track from what the player draws. One timer, no page script.
import type { AdapterNotice } from "./adapter";
import { type CaptionTrack, createCaptionTrack } from "./youtube-captions";
import {
  adShowing,
  captionButton,
  findPlayer,
  findVideo,
  hideOwnCaptions,
  isLive,
  readSnapshot,
  watchVideoId,
} from "./youtube-dom";

const POLL_MS = 100;
/** After a page change, old captions may still be in the page: ignore them until the new video loads. */
const SETTLE_MS = 1_500;
const SETTLED_AFTER_LOAD_MS = 250;

export interface PageNow {
  player: HTMLElement | null;
  video: HTMLVideoElement | null;
  id: string | null;
  ad: boolean;
  live: boolean;
  /** A film (not an ad, not a page without a video) is in the player. */
  active: boolean;
}

export class YoutubeWatcher {
  readonly track: CaptionTrack = createCaptionTrack();
  private readonly win: Window;
  private readonly timer: number;
  private videoId: string | null = null;
  private bound: HTMLVideoElement | null = null;
  private unbindVideo: () => void = () => undefined;
  private unhide: (() => void) | null = null;
  private settleUntil = 0;
  private wasAd = false;
  private lastKey = "";

  constructor(
    private readonly doc: Document,
    private readonly emit: () => void,
  ) {
    this.win = doc.defaultView ?? window;
    doc.addEventListener("yt-navigate-start", this.onNavigateStart);
    this.timer = this.win.setInterval(() => this.poll(), POLL_MS);
    this.poll();
  }

  now(): PageNow {
    const player = findPlayer(this.doc);
    const video = player ? findVideo(player) : null;
    const id = watchVideoId(this.win.location);
    const ad = player !== null && adShowing(player);
    const live = player !== null && video !== null && isLive(player, video);
    return { player, video, id, ad, live, active: id !== null && video !== null && !ad };
  }

  /** Why there is nothing to show right now, if the user can do something about it. */
  notice(now: PageNow = this.now()): AdapterNotice | null {
    if (!now.active || !now.player) return null;
    if (now.live) return "live";
    if (readSnapshot(now.player).lines.length > 0) return null;
    const button = captionButton(now.player);
    return button === "none" ? "noCaptions" : button === "off" ? "captionsOff" : null;
  }

  dispose(): void {
    this.win.clearInterval(this.timer);
    this.doc.removeEventListener("yt-navigate-start", this.onNavigateStart);
    this.unbindVideo();
    this.setHidden(false);
    this.track.reset();
  }

  private readonly onNavigateStart = () => {
    this.track.jump();
    this.unsettle();
  };

  private unsettle(ms = SETTLE_MS): void {
    this.settleUntil = this.win.performance.now() + ms;
  }

  private poll(): void {
    const now = this.now();
    if (now.id !== this.videoId) {
      this.videoId = now.id;
      this.track.reset();
      this.unsettle();
    }
    if (now.ad !== this.wasAd) {
      this.track.jump(); // the ad's time is not film time; its captions must not become film cues
      this.unsettle(SETTLED_AFTER_LOAD_MS);
    }
    this.wasAd = now.ad;
    this.bindVideo(now.video);
    this.setHidden(
      now.active && !now.live && now.player !== null && captionButton(now.player) === "on",
    );
    this.record(now);
    const key = `${now.id}|${now.active}|${this.notice(now)}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.emit();
    }
  }

  private record({ player, video, active, live }: PageNow): void {
    const ready = this.win.performance.now() >= this.settleUntil;
    if (!active || live || !player || !video || !ready || video.seeking) return;
    this.track.ingest(readSnapshot(player), Math.round(video.currentTime * 1000));
  }

  private bindVideo(video: HTMLVideoElement | null): void {
    if (video === this.bound) return;
    this.unbindVideo();
    this.bound = video;
    this.track.jump();
    this.unsettle();
    if (!video) {
      this.unbindVideo = () => undefined;
      this.emit();
      return;
    }
    const onLoad = () => this.unsettle(SETTLED_AFTER_LOAD_MS);
    const onJump = () => {
      this.track.jump();
      this.unsettle(SETTLED_AFTER_LOAD_MS); // the page may still draw the old line for a moment
    };
    video.addEventListener("seeked", onJump);
    video.addEventListener("loadedmetadata", onLoad);
    video.addEventListener("emptied", onLoad);
    video.addEventListener("seeking", onJump);
    this.unbindVideo = () => {
      video.removeEventListener("loadedmetadata", onLoad);
      video.removeEventListener("emptied", onLoad);
      video.removeEventListener("seeking", onJump);
      video.removeEventListener("seeked", onJump);
    };
    this.emit();
  }

  private setHidden(hide: boolean): void {
    if (hide && !this.unhide) this.unhide = hideOwnCaptions(this.doc);
    if (!hide && this.unhide) {
      this.unhide();
      this.unhide = null;
    }
  }
}

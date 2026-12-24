// Follows a page with an ordinary <video> for the generic adapter: which video is the film, which of its
// text tracks to read (and loads them, "hidden" only), or the subtitle text the player draws itself
// (Jellyfin). One timer, no page-world script, no network.
import type { Cue } from "@lumiglot/core";
import { DEFAULT_SETTINGS } from "../shared/settings";
import { chooseTracks, cueListKey, cuesFrom } from "./generic-tracks";
import { chooseVideo, MIN_FILM_AREA, visibleArea } from "./generic-video";
import { addPageStyle } from "./page-style";
import { drawnSubtitles, HIDE_PLAYER_TEXT, largestFrame, readPlayerText } from "./player-dom";
import { TrackModes } from "./track-modes";
import { createCaptionTrack } from "./youtube-captions";

const POLL_MS = 150;
/** Tracks load a moment after we ask: say "nothing readable" only after this long with a film. */
const SETTLE_MS = 2_000;
const MAX_VIDEOS = 20;

export type Source = "tracks" | "player" | "drawn" | "none";

/** The cues of one track, read again only when its cue list changes. */
class TrackReader {
  private track: TextTrack | null = null;
  private key = "";
  private list: Cue[] = [];
  read(track: TextTrack | null): readonly Cue[] {
    const key = cueListKey(track?.cues);
    if (track !== this.track || key !== this.key) {
      this.track = track;
      this.key = key;
      this.list = cuesFrom(track?.cues);
    }
    return this.list;
  }
}

export class GenericWatcher {
  learnerLang: string = DEFAULT_SETTINGS.nativeLang;
  video: HTMLVideoElement | null = null;
  frame: HTMLIFrameElement | null = null;
  source: Source = "none";
  originalTrack: TextTrack | null = null;
  private readonly win: Window;
  private readonly timer: number;
  private readonly modes = new TrackModes<TextTrack>();
  private readonly original = new TrackReader();
  private readonly native = new TrackReader();
  private readonly drawn = createCaptionTrack();
  private readonly drawnNative = createCaptionTrack();
  private trackCues: { original: readonly Cue[]; native: readonly Cue[] } = {
    original: [],
    native: [],
  };
  private chosenAt = 0;
  private unbind: () => void = () => undefined;
  private unhide: (() => void) | null = null;
  private lastKey = "";

  constructor(
    private readonly doc: Document,
    private readonly emit: () => void,
  ) {
    this.win = doc.defaultView ?? window;
    this.timer = this.win.setInterval(() => this.poll(), POLL_MS);
    this.poll();
  }

  cues(): readonly Cue[] {
    if (this.source === "tracks") return this.trackCues.original;
    return this.source === "player" ? this.drawn.cues() : [];
  }

  nativeCues(): readonly Cue[] {
    if (this.source === "tracks") return this.trackCues.native;
    return this.source === "player" ? this.drawnNative.cues() : [];
  }

  /** Why there is nothing to read, if the user should know. */
  notice(): "inFrame" | "unreadable" | "noSubtitles" | null {
    if (!this.video) return this.frame ? "inFrame" : null;
    if (this.source === "drawn") return "unreadable";
    const settled = this.win.performance.now() - this.chosenAt >= SETTLE_MS;
    return this.source === "none" && settled ? "noSubtitles" : null;
  }

  dispose(): void {
    this.win.clearInterval(this.timer);
    this.unbind();
    this.modes.restoreExcept();
    this.setHidden(false);
    this.drawn.reset();
    this.drawnNative.reset();
  }

  /** Runs now (also when the learner's language changes). */
  poll(): void {
    this.follow(this.pickVideo());
    const video = this.video;
    this.frame = video ? null : largestFrame(this.doc, MIN_FILM_AREA);
    this.readTracks(video);
    if (video) this.readPlayer(video);
    this.source = this.sourceNow(video);
    this.setHidden(this.source === "tracks" || this.source === "player");
    const key = [
      this.chosenAt,
      this.frame !== null,
      this.source,
      this.notice(),
      this.originalTrack?.label,
    ].join("|");
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.emit();
    }
  }

  private pickVideo(): HTMLVideoElement | null {
    const viewport = { width: this.win.innerWidth, height: this.win.innerHeight };
    const items = [...this.doc.querySelectorAll("video")].slice(0, MAX_VIDEOS).map((video) => ({
      video,
      facts: {
        area: video.isConnected ? visibleArea(video.getBoundingClientRect(), viewport) : 0,
        playing: !video.paused && !video.ended,
      },
    }));
    return chooseVideo(items, this.video);
  }

  private follow(video: HTMLVideoElement | null): void {
    if (video === this.video) return;
    this.unbind();
    this.modes.restoreExcept();
    this.drawn.reset();
    this.drawnNative.reset();
    this.video = video;
    this.chosenAt = this.win.performance.now();
    if (!video) {
      this.unbind = () => undefined;
      return;
    }
    const onJump = () => {
      this.drawn.jump();
      this.drawnNative.jump();
    };
    const onNewMedia = () => {
      onJump();
      this.drawn.reset();
      this.drawnNative.reset();
    };
    video.addEventListener("seeking", onJump);
    video.addEventListener("emptied", onNewMedia);
    this.unbind = () => {
      video.removeEventListener("seeking", onJump);
      video.removeEventListener("emptied", onNewMedia);
    };
  }

  private readTracks(video: HTMLVideoElement | null): void {
    const tracks = video ? [...video.textTracks].slice(0, 50) : [];
    const elements = video ? [...video.querySelectorAll("track")] : [];
    const isDefault = (track: TextTrack) => elements.some((el) => el.track === track && el.default);
    const choice = chooseTracks(tracks, this.learnerLang, isDefault);
    const wanted = [choice.original, choice.native].filter((t): t is TextTrack => t !== null);
    this.modes.restoreExcept(new Set(wanted));
    for (const track of wanted) this.modes.load(track);
    this.originalTrack = choice.original;
    this.trackCues = {
      original: this.original.read(choice.original),
      native: this.native.read(choice.native),
    };
  }

  private readPlayer(video: HTMLVideoElement): void {
    if (this.trackCues.original.length > 0 || video.seeking) return;
    const text = readPlayerText(this.doc);
    if (!text.present) return;
    const now = Math.round(video.currentTime * 1000);
    this.drawn.ingest({ lines: text.primary, rolling: false }, now);
    this.drawnNative.ingest({ lines: text.secondary, rolling: false }, now);
  }

  private sourceNow(video: HTMLVideoElement | null): Source {
    if (!video) return "none";
    if (this.trackCues.original.length > 0) return "tracks";
    if (readPlayerText(this.doc).present || this.drawn.cues().length > 0) return "player";
    return drawnSubtitles(this.doc, video) ? "drawn" : "none";
  }

  private setHidden(hide: boolean): void {
    if (hide && !this.unhide) this.unhide = addPageStyle(this.doc, HIDE_PLAYER_TEXT);
    if (!hide && this.unhide) {
      this.unhide();
      this.unhide = null;
    }
  }
}

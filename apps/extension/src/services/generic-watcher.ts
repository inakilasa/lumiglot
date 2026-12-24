// Follows a page with an ordinary <video> for the generic adapter: which video is the film, which of its
// text tracks to read (and loads them, "hidden" only), or the subtitle text the player draws itself
// (Jellyfin). One timer, no page-world script, no network.
import type { Cue } from "@lumiglot/core";
import { DEFAULT_SETTINGS } from "../shared/settings";
import { chooseTracks, cueListKey, cuesFrom } from "./generic-tracks";
import { chooseVideo, MIN_FILM_AREA, visibleArea } from "./generic-video";
import { addPageStyle } from "./page-style";
import {
  drawnSubtitles,
  HIDE_PLAYER_TEXT,
  largestFrame,
  type PlayerText,
  readPlayerText,
} from "./player-dom";
import { TrackModes } from "./track-modes";
import { createCaptionTrack } from "./youtube-captions";

const POLL_MS = 150;
/** Tracks load a moment after we ask: say "nothing readable" only after this long with a film. */
const SETTLE_MS = 2_000;
const MAX_VIDEOS = 20;
const FULL_READ_MS = 1_000;
const DRAWN_EVERY = 7; // polls between two looks for a canvas over the video (~1 s)

export type Source = "tracks" | "player" | "drawn" | "none";

/** The cues of one track, read again only when its cue list changes. */
class TrackReader {
  private track: TextTrack | null = null;
  private key = "";
  private read_ = 0;
  private firstStart: number | undefined;
  private list: Cue[] = [];
  private fullReadAt = Number.NEGATIVE_INFINITY;
  read(track: TextTrack | null, now: number): readonly Cue[] {
    const cues = track?.cues;
    const key = cueListKey(cues);
    if (track === this.track && key === this.key) return this.list;
    const count = cues?.length ?? 0;
    // A player that appends cues as it goes (hls.js, Shaka): read only the new ones.
    const grew =
      track === this.track &&
      count > this.read_ &&
      (this.read_ === 0 || cues?.[0]?.startTime === this.firstStart);
    // A page rewriting its whole cue list on every poll costs one full read a second at most.
    if (track === this.track && !grew && now - this.fullReadAt < FULL_READ_MS) return this.list;
    if (!grew) this.fullReadAt = now;
    this.list = grew
      ? [...this.list, ...cuesFrom(cues, this.read_)].sort((a, b) => a.startMs - b.startMs)
      : cuesFrom(cues);
    this.track = track;
    this.key = key;
    this.read_ = count;
    this.firstStart = cues?.[0]?.startTime;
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
  private disposed = false;
  private polls = 0;
  private drawnSeen = false;
  private readableAt = Number.NEGATIVE_INFINITY;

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
    this.disposed = true;
    this.win.clearInterval(this.timer);
    this.unbind();
    this.modes.restoreExcept();
    this.setHidden(false);
    this.drawn.reset();
    this.drawnNative.reset();
  }

  /** Runs now (also when the learner's language changes). */
  poll(): void {
    if (this.disposed) return;
    this.polls++;
    this.follow(this.pickVideo());
    const video = this.video;
    this.frame = video ? null : largestFrame(this.doc, MIN_FILM_AREA);
    this.readTracks(video);
    const text = video ? readPlayerText(this.doc) : null;
    if (video && text) this.readPlayer(video, text);
    this.source = this.sourceNow(video, text);
    const now = this.win.performance.now();
    if (this.source === "tracks" || this.source === "player") this.readableAt = now;
    // Kept a moment after the source goes quiet (a track's cues still loading): no flash of the page's text.
    this.setHidden(video !== null && now - this.readableAt < SETTLE_MS);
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
        area: visibleArea(video.getBoundingClientRect(), viewport),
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
    this.drawnSeen = false;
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
      this.chosenAt = this.win.performance.now(); // next episode in the same element: settle again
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
      original: this.original.read(choice.original, this.win.performance.now()),
      native: this.native.read(choice.native, this.win.performance.now()),
    };
  }

  private readPlayer(video: HTMLVideoElement, text: PlayerText): void {
    if (this.trackCues.original.length > 0 || video.seeking || !text.present) return;
    const now = Math.round(video.currentTime * 1000);
    this.drawn.ingest({ lines: text.primary, rolling: false }, now);
    this.drawnNative.ingest({ lines: text.secondary, rolling: false }, now);
  }

  private sourceNow(video: HTMLVideoElement | null, text: PlayerText | null): Source {
    if (!video) return "none";
    if (this.trackCues.original.length > 0) return "tracks";
    if (text?.present || this.drawn.cues().length > 0) return "player";
    // Canvases are looked for only every few polls: it walks the page's layout.
    if (this.polls % DRAWN_EVERY === 1) this.drawnSeen = drawnSubtitles(this.doc, video);
    return this.drawnSeen ? "drawn" : "none";
  }

  private setHidden(hide: boolean): void {
    if (hide && !this.unhide) this.unhide = addPageStyle(this.doc, HIDE_PLAYER_TEXT);
    if (!hide && this.unhide) {
      this.unhide();
      this.unhide = null;
    }
  }
}

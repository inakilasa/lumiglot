// What the overlay needs from a streaming service or player, and nothing else. One adapter per
// service in this folder (M8-T2 YouTube, M8-T2b generic video, M8-T3 Netflix only add adapters).
// Anything the adapter reads from the page (titles, captions) is untrusted text.
import type { Cue } from "@lumiglot/core";

export interface AdapterCapabilities {
  /** The adapter can pause and resume the film. */
  pause: boolean;
  /** The adapter can jump to a time. */
  seek: boolean;
}

/** Why the adapter has nothing to show right now, when the user can do something about it. */
export type AdapterNotice =
  | "captionsOff"
  | "noCaptions"
  | "live"
  /** Generic video: the film is in another site's frame, which the extension cannot reach. */
  | "inFrame"
  /** The player draws its subtitles as pictures (PGS, ASS on a canvas). */
  | "unreadable"
  /** Generic video: no text subtitles the extension can read. */
  | "noSubtitles";

export interface AdapterSession {
  /** Stable name of the adapter, for diagnostics. */
  readonly id: string;
  readonly capabilities: AdapterCapabilities;
  /** Film time in milliseconds, or null while unknown. */
  timeMs(): number | null;
  playing(): boolean;
  /** The element to watch for size changes, if there is one. */
  videoElement(): Element | null;
  /** Where the picture is, in window coordinates. null = no picture to follow (the overlay hides). */
  videoRect(): DOMRectReadOnly | null;
  /** Subtitle source: the cues known so far. */
  cues(): readonly Cue[];
  /** Language of `cues()` as a tag ("en"); "en" when the adapter cannot tell. */
  language(): string;
  /** Optional second track in the learner's language, timed like `cues()`. Absent = none. */
  nativeCues?(): readonly Cue[];
  /** Set while there is no line to show and the reason is worth saying (captions off in the player, a live stream). */
  notice?(): AdapterNotice | null;
  /** The learner's language changed: an adapter with several tracks picks its second track again. */
  setLearnerLanguage?(lang: string): void;
  title(): string | null;
  pause(): void;
  play(): void;
  seek(timeMs: number): void;
  /** Called when the cues or the video change under the overlay. Returns the unsubscribe function. */
  onChange(listener: () => void): () => void;
  dispose(): void;
}

export interface ServiceAdapter {
  readonly id: string;
  /** Cheap check: is this page one this adapter understands? */
  matches(doc: Document): boolean;
  connect(doc: Document): AdapterSession | null;
}

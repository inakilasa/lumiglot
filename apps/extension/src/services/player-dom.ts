// What the generic adapter reads from a page besides <video> text tracks. Untrusted page content:
// only `textContent` and element names are read, nothing is ever parsed as HTML.
//
// Jellyfin's web player (jellyfin-web, src/plugins/htmlVideoPlayer/plugin.js, read 2026-12-24) draws
// text subtitles in one of two ways: as cues of a text track it adds to the <video> (label
// "manualTrack", mode "showing"), which the text-track route reads, or, when its "custom subtitles"
// setting or the browser needs it, as text in `.videoSubtitles .videoSubtitlesInner` (lines split by
// <br>), with a second language in `.videoSecondarySubtitlesInner`. ASS/SSA (libass-wasm) and PGS /
// VobSub (libbitsub) are drawn on a canvas: there is no text to read.
import { visibleArea } from "./generic-video";
import { cleanLines } from "./youtube-captions";

const PRIMARY = ".videoSubtitles .videoSubtitlesInner";
const SECONDARY = ".videoSubtitles .videoSecondarySubtitlesInner";
const CONTAINER = ".videoSubtitles";
const MAX_NODES = 200;
const MAX_CANVASES = 20;
const MAX_FRAMES = 20;
/** A canvas covering at least this much of the video is a drawn subtitle layer (or a game, which has no text either). */
const CANVAS_COVER = 0.5;

/** The text of an element with <br> as line breaks, walking at most a few hundred nodes. */
function linesOf(element: Element): string[] {
  const parts: string[] = [];
  let seen = 0;
  const walk = (node: Node) => {
    if (++seen > MAX_NODES) return;
    if (node.nodeType === 3) parts.push(node.nodeValue ?? "");
    else if (node.nodeName === "BR") parts.push("\n");
    else if (node.nodeType === 1) for (const child of node.childNodes) walk(child);
  };
  walk(element);
  return cleanLines(parts.join("").split("\n"));
}

export interface PlayerText {
  /** The player draws its subtitles as page text (even if nothing is on screen right now). */
  present: boolean;
  primary: string[];
  secondary: string[];
}

export function readPlayerText(doc: Document): PlayerText {
  const primary = doc.querySelector(PRIMARY);
  const secondary = doc.querySelector(SECONDARY);
  return {
    present: doc.querySelector(CONTAINER) !== null,
    primary: primary ? linesOf(primary) : [],
    secondary: secondary ? linesOf(secondary) : [],
  };
}

const overlap = (a: DOMRectReadOnly, b: DOMRectReadOnly): number => {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
};

/** A canvas lies over the video: subtitles drawn as pictures (ASS, PGS), which cannot be read as text. */
export function drawnSubtitles(doc: Document, video: Element): boolean {
  const rect = video.getBoundingClientRect();
  const area = rect.width * rect.height;
  if (area <= 0) return false;
  const canvases = [...doc.querySelectorAll("canvas")].slice(0, MAX_CANVASES);
  return canvases.some(
    (canvas) => overlap(canvas.getBoundingClientRect(), rect) >= area * CANVAS_COVER,
  );
}

/** Hides the page's own subtitle text (text tracks it shows, Jellyfin's custom element) while our box shows the line. `video::cue` covers every video of the page, not only the film: acceptable, the box shows the film's lines. */
export const HIDE_PLAYER_TEXT = [
  `${CONTAINER} { opacity: 0 !important; }`,
  "video::cue { color: transparent !important; background: transparent !important; text-shadow: none !important; visibility: hidden !important; }",
].join("\n");

/** The biggest visible iframe, when the film is probably inside another site's frame we cannot reach. */
export function largestFrame(doc: Document, minArea: number): HTMLIFrameElement | null {
  const viewport = {
    width: doc.defaultView?.innerWidth ?? 0,
    height: doc.defaultView?.innerHeight ?? 0,
  };
  let best: { frame: HTMLIFrameElement; area: number } | null = null;
  for (const frame of [...doc.querySelectorAll("iframe")].slice(0, MAX_FRAMES)) {
    const area = visibleArea(frame.getBoundingClientRect(), viewport);
    if (area >= minArea && (!best || area > best.area)) best = { frame, area };
  }
  return best?.frame ?? null;
}

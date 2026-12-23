// Everything the YouTube adapter reads from the page, in one place. All of it is untrusted page
// content: only `textContent`, attributes and class names are read, nothing is ever parsed as HTML.
import type { CaptionSnapshot } from "./youtube-captions";

const VIDEO_ID = /^[\w-]{6,20}$/;
const MAX_TITLE = 200;
const MAX_WINDOWS = 4;
const MAX_ROWS = 4;
const MAX_ROW_CHARS = 1_200;

/** The id of the video on a watch page; null on the home page, Shorts, search... */
export function watchVideoId(loc: { pathname: string; search: string }): string | null {
  if (loc.pathname !== "/watch") return null;
  const id = new URLSearchParams(loc.search).get("v");
  return id !== null && VIDEO_ID.test(id) ? id : null;
}

export const findPlayer = (doc: Document): HTMLElement | null =>
  doc.querySelector<HTMLElement>("#movie_player");

export const findVideo = (player: Element): HTMLVideoElement | null =>
  player.querySelector<HTMLVideoElement>("video.html5-main-video") ??
  player.querySelector<HTMLVideoElement>("video");

/** An advertisement is on the player (it uses the same <video> element as the film). */
export const adShowing = (player: Element): boolean =>
  player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting");

export const isLive = (player: Element, video: HTMLVideoElement): boolean =>
  video.duration === Number.POSITIVE_INFINITY ||
  player.querySelector(".ytp-time-display.ytp-live") !== null;

export type CaptionButton = "on" | "off" | "none";

/** The state of the player's own subtitles (CC) button. "none" = the video has no subtitles to turn on. */
export function captionButton(player: Element): CaptionButton {
  const button = player.querySelector<HTMLElement>(".ytp-subtitles-button");
  if (!button || button.hidden) return "none";
  const view = button.ownerDocument.defaultView;
  if (view?.getComputedStyle(button).display === "none") return "none";
  return button.getAttribute("aria-pressed") === "true" ? "on" : "off";
}

/** The caption lines on screen now, one string per visual line. */
export function readSnapshot(player: Element): CaptionSnapshot {
  const lines: string[] = [];
  let rolling = false;
  const windows = [...player.querySelectorAll(".ytp-caption-window-container .caption-window")];
  for (const win of windows.slice(0, MAX_WINDOWS)) {
    rolling ||= win.classList.contains("ytp-caption-window-rollup");
    const visual = win.querySelectorAll(".caption-visual-line");
    const rows = visual.length > 0 ? [...visual] : [...win.querySelectorAll(".captions-text")];
    for (const row of rows.slice(0, MAX_ROWS))
      lines.push((row.textContent ?? "").slice(0, MAX_ROW_CHARS));
  }
  return { lines, rolling };
}

export function readTitle(doc: Document): string | null {
  const heading = doc.querySelector("ytd-watch-metadata h1, #title h1")?.textContent?.trim();
  const fromTab = doc.title.replace(/^\(\d+\)\s*/, "").replace(/\s*-\s*YouTube$/, "");
  return (heading || fromTab).slice(0, MAX_TITLE) || null;
}

const HIDE_RULE = ".ytp-caption-window-container { opacity: 0 !important; }";

/**
 * Hides YouTube's own caption text (it stays in the page, so we can still read it) while our box shows
 * the line. Returns what undoes it. A constructable stylesheet is not blocked by a page's style rules.
 */
export function hideOwnCaptions(doc: Document): () => void {
  const win = doc.defaultView;
  if (win && "adoptedStyleSheets" in doc) {
    try {
      const sheet = new win.CSSStyleSheet();
      sheet.replaceSync(HIDE_RULE);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      return () => {
        try {
          doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
        } catch {
          sheet.replaceSync(""); // cannot unlist it: an empty sheet hides nothing
        }
      };
    } catch {
      // fall through to a <style> element
    }
  }
  const style = doc.createElement("style");
  style.textContent = HIDE_RULE;
  (doc.head ?? doc.documentElement).append(style);
  return () => style.remove();
}

// YouTube adapter (M8-T2). Reads what the user's own player shows in their own tab: the captions it
// draws on screen, the play state and the clock. No network, no page-world script, nothing about the
// video leaves the tab. See docs/adr/0010-youtube-captions-route.md.
import type { Cue } from "@lumiglot/core";
import type { AdapterSession, ServiceAdapter } from "./adapter";
import { guessLanguage } from "./language-guess";
import { readTitle } from "./youtube-dom";
import { YoutubeWatcher } from "./youtube-watcher";

const HOSTS = new Set(["www.youtube.com", "youtube.com"]);
const TEST_MARKER = "data-lumiglot-test-youtube";
const GUESS_EVERY = 8; // cues between two guesses of the caption language

export const youtubeAdapter: ServiceAdapter = {
  id: "youtube",
  matches: (doc) =>
    HOSTS.has(doc.location?.hostname ?? "") ||
    (__TEST_PAGE__ && doc.documentElement.hasAttribute(TEST_MARKER)),
  connect: (doc) => createYoutubeSession(doc),
};

function languageGuesser(): (cues: readonly Cue[]) => string {
  let language = "en";
  let guessedAt = -GUESS_EVERY;
  return (cues) => {
    if (cues.length < guessedAt) guessedAt = -GUESS_EVERY; // a new video: guess again
    if (cues.length - guessedAt >= GUESS_EVERY) {
      language = guessLanguage(cues.slice(0, 60).map((cue) => cue.text));
      guessedAt = cues.length;
    }
    return language;
  };
}

export function createYoutubeSession(doc: Document): AdapterSession {
  const listeners = new Set<() => void>();
  const watcher = new YoutubeWatcher(doc, () => {
    for (const listener of [...listeners]) listener();
  });
  const guess = languageGuesser();
  const video = () => watcher.now().video;
  return {
    id: "youtube",
    capabilities: { pause: true, seek: true },
    timeMs() {
      const now = watcher.now();
      return now.active && now.video ? Math.round(now.video.currentTime * 1000) : null;
    },
    playing: () => video()?.paused === false && video()?.ended === false,
    videoElement: video,
    videoRect() {
      const now = watcher.now();
      return now.active && now.video?.isConnected ? now.video.getBoundingClientRect() : null;
    },
    cues() {
      const now = watcher.now();
      // Captions turned off in the player: show the reason, not the lines recorded before.
      const shown = now.active && !now.live && watcher.notice(now) !== "captionsOff";
      return shown ? watcher.track.cues() : [];
    },
    language: () => guess(watcher.track.cues()),
    notice: () => watcher.notice(),
    title: () => readTitle(doc),
    pause: () => video()?.pause(),
    play: () =>
      void video()
        ?.play()
        .catch(() => undefined),
    seek(timeMs) {
      const v = video();
      if (v) v.currentTime = Math.max(0, timeMs / 1000);
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      watcher.dispose();
      listeners.clear();
    },
  };
}

// Generic adapter (M8-T2b): any page with an ordinary <video>, on sites the user turned on one by one
// (Jellyfin's web player among them). Tried after the specific adapters. Reads only what the page
// already has: the video's text tracks, or the subtitle text its player draws. No network, no page
// script, never touches DRM or the stream.
import type { Cue } from "@lumiglot/core";
import type { AdapterSession, ServiceAdapter } from "./adapter";
import { primaryLanguage } from "./generic-tracks";
import { GenericWatcher } from "./generic-watcher";
import { guessLanguage } from "./language-guess";

const MAX_TITLE = 200;

export const genericAdapter: ServiceAdapter = {
  id: "generic",
  matches: () => true,
  connect: (doc) => createGenericSession(doc),
};

function languageOf(watcher: GenericWatcher): string {
  const tagged = watcher.source === "tracks" ? primaryLanguage(watcher.originalTrack?.language ?? "") : "";
  if (tagged !== "") return tagged;
  const cues: readonly Cue[] = watcher.cues();
  return guessLanguage(cues.slice(0, 60).map((cue) => cue.text));
}

export function createGenericSession(doc: Document): AdapterSession {
  const listeners = new Set<() => void>();
  const watcher = new GenericWatcher(doc, () => {
    for (const listener of [...listeners]) listener();
  });
  let language = { cues: -1, tag: "en" };
  return {
    id: "generic",
    capabilities: { pause: true, seek: true },
    timeMs: () => (watcher.video ? Math.round(watcher.video.currentTime * 1000) : null),
    playing: () => watcher.video?.paused === false && !watcher.video.ended,
    videoElement: () => watcher.video ?? watcher.frame,
    videoRect() {
      const element = watcher.video ?? watcher.frame;
      return element?.isConnected ? element.getBoundingClientRect() : null;
    },
    cues: () => watcher.cues(),
    nativeCues: () => watcher.nativeCues(),
    language() {
      const count = watcher.cues().length;
      if (count !== language.cues) language = { cues: count, tag: languageOf(watcher) };
      return language.tag;
    },
    notice: () => watcher.notice(),
    setLearnerLanguage(lang) {
      if (lang === watcher.learnerLang) return;
      watcher.learnerLang = lang;
      watcher.poll();
    },
    title: () => doc.title.trim().slice(0, MAX_TITLE) || null,
    pause: () => watcher.video?.pause(),
    play: () =>
      void watcher.video?.play().catch(() => undefined),
    seek(timeMs) {
      if (watcher.video) watcher.video.currentTime = Math.max(0, timeMs / 1000);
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

// Generic adapter (M8-T2b): any page with an ordinary <video>, on sites the user turned on one by one
// (Jellyfin's web player among them). Tried after the specific adapters. Reads only what the page
// already has: the video's text tracks, or the subtitle text its player draws. No network, no page
// script, never touches DRM or the stream.
import type { Cue } from "@lumiglot/core";
import type { AdapterSession, ServiceAdapter } from "./adapter";
import { primaryLanguage } from "./generic-tracks";
import { GenericWatcher } from "./generic-watcher";
import { guessLanguage } from "./language-guess";
import { cleanLines } from "./youtube-captions";

const MAX_TITLE = 200;

export const genericAdapter: ServiceAdapter = {
  id: "generic",
  matches: () => true,
  connect: (doc) => createGenericSession(doc),
};

function languageOf(watcher: GenericWatcher): string {
  const tagged =
    watcher.source === "tracks" ? primaryLanguage(watcher.originalTrack?.language ?? "") : "";
  if (tagged !== "") return tagged;
  const cues: readonly Cue[] = watcher.cues();
  return guessLanguage(cues.slice(0, 60).map((cue) => cue.text));
}

/** A small stable number per object, to tell tracks apart in a string key. */
function objectIds() {
  const ids = new WeakMap<object, number>();
  let next = 1;
  return {
    id(item: object | null): number {
      if (item === null) return 0;
      if (!ids.has(item)) ids.set(item, next++);
      return ids.get(item) ?? 0;
    },
  };
}

export function createGenericSession(doc: Document): AdapterSession {
  const trackIds = objectIds();
  const listeners = new Set<() => void>();
  const watcher = new GenericWatcher(doc, () => {
    for (const listener of [...listeners]) listener();
  });
  let language = { key: "", tag: "en" };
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
      // Another track of the same film has about as many cues: the key names the track too.
      const key = `${watcher.cues().length}|${watcher.source}|${trackIds.id(watcher.originalTrack)}`;
      if (key !== language.key) language = { key, tag: languageOf(watcher) };
      return language.tag;
    },
    notice: () => watcher.notice(),
    setLearnerLanguage(lang) {
      if (lang === watcher.learnerLang) return;
      watcher.learnerLang = lang;
      watcher.poll();
    },
    title: () =>
      cleanLines([doc.title.slice(0, MAX_TITLE * 4)])
        .join(" ")
        .slice(0, MAX_TITLE) || null,
    pause: () => watcher.video?.pause(),
    play: () => void watcher.video?.play().catch(() => undefined),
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

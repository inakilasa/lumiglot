// The first adapter: our own test page (apps/extension/test-page). An HTML5 video plus its
// subtitles as WebVTT in a `<script type="text/vtt" id="lumiglot-vtt">` block. No third-party media.
import type { Cue } from "@lumiglot/core";
import { parseSubtitles } from "@lumiglot/subtitles";
import type { AdapterSession, ServiceAdapter } from "./adapter";

const MARKER = "data-lumiglot-test-page";

function readCues(doc: Document): Cue[] {
  const text = doc.getElementById("lumiglot-vtt")?.textContent?.slice(0, 200_000) ?? "";
  try {
    return parseSubtitles(text).cues;
  } catch {
    return [];
  }
}

export const testPageAdapter: ServiceAdapter = {
  id: "test-page",
  matches: (doc) => doc.documentElement.hasAttribute(MARKER),
  connect(doc): AdapterSession | null {
    const video = doc.querySelector("video");
    if (!video) return null;
    const cues = readCues(doc);
    return {
      id: "test-page",
      capabilities: { pause: true, seek: true },
      timeMs: () =>
        Number.isFinite(video.currentTime) ? Math.round(video.currentTime * 1000) : null,
      playing: () => !video.paused && !video.ended,
      videoElement: () => video,
      videoRect: () => (video.isConnected ? video.getBoundingClientRect() : null),
      cues: () => cues,
      title: () => doc.title.slice(0, 200) || null,
      pause: () => video.pause(),
      play: () => void video.play().catch(() => undefined),
      seek: (timeMs) => {
        video.currentTime = Math.max(0, timeMs / 1000);
      },
      onChange(listener) {
        const events = ["loadedmetadata", "seeked", "resize"] as const;
        for (const name of events) video.addEventListener(name, listener);
        return () => {
          for (const name of events) video.removeEventListener(name, listener);
        };
      },
      dispose: () => undefined,
    };
  },
};

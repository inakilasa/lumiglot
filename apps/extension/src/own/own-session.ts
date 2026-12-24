// Puts the learner's own file in front of any adapter (M8-T4): the page's video still gives the time
// (its own clock), the file gives the lines. Without a file the adapter is untouched.
import type { AdapterSession } from "../services/adapter";
import { guessLanguage } from "../services/language-guess";
import type { OwnTrack } from "./own-track";

export function withOwnSubtitles(session: AdapterSession, own: OwnTrack): AdapterSession {
  let language = { cues: own.cues(), tag: "en" };
  const has = () => own.current !== null;
  return {
    id: session.id,
    capabilities: session.capabilities,
    timeMs: () => session.timeMs(),
    playing: () => session.playing(),
    videoElement: () => session.videoElement(),
    videoRect: () => session.videoRect(),
    cues: () => (has() ? own.cues() : session.cues()),
    language() {
      if (!has()) return session.language();
      const cues = own.cues();
      if (cues !== language.cues)
        language = { cues, tag: guessLanguage(cues.slice(0, 60).map((c) => c.text)) };
      return language.tag;
    },
    // The file has one language: no second track from it.
    nativeCues: () => (has() ? [] : (session.nativeCues?.() ?? [])),
    notice: () => (has() ? null : (session.notice?.() ?? null)),
    setLearnerLanguage: (lang) => session.setLearnerLanguage?.(lang),
    title: () => session.title(),
    pause: () => session.pause(),
    play: () => session.play(),
    seek: (ms) => session.seek(ms),
    onChange(listener) {
      const offAdapter = session.onChange(listener);
      const offOwn = own.onChange(listener);
      return () => {
        offAdapter();
        offOwn();
      };
    },
    dispose: () => session.dispose(),
  };
}

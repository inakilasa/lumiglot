import { degrade, film } from "./engine-trials";
import { type Answer, spokenText } from "./fakes";
import type { Segment } from "./follow-trials";

// Fake transcribers for the follow loop (M5-T4e): what Whisper "hears" in a window of a
// timeline (plays, seeks and pauses), from the words really spoken there. No model anywhere.

/** What the fake hears of the film between two film times. */
export type FilmWords = (fromMediaMs: number, toMediaMs: number) => string;

export const FOLLOW_TRANSCRIBERS = {
  /** The words spoken. */
  perfect: (from, to) => spokenText(film, from, to),
  /** A noisy room: every 3rd word misheard, every 5th dropped. */
  degraded: (from, to) => degrade(spokenText(film, from, to)),
  /** Words of another scene (10 min later): must never move the clock. */
  "other scene": (from, to) => spokenText(film, from + 600_000, to + 600_000),
  /** Music or noise: Whisper loops on one word. */
  looping: () => "you you you you",
} satisfies Record<string, FilmWords>;

export type FollowTranscriberName = keyof typeof FOLLOW_TRANSCRIBERS;

/**
 * An `Answer` for `fakeTranscriber(audio, 0, …)` over a timeline: the heard window is mapped
 * through each `play` segment to film time; pauses add nothing.
 */
export function timelineAnswer(segments: readonly Segment[], words: FilmWords): Answer {
  return (window) => {
    if (!window) return "";
    const parts: string[] = [];
    let at = 0;
    for (const s of segments) {
      const from = Math.max(at, window.fromMs);
      const to = Math.min(at + s.ms, window.toMs);
      if ("play" in s && to > from) {
        const rate = s.rate ?? 1;
        parts.push(words(s.play + (from - at) * rate, s.play + (to - at) * rate));
      }
      at += s.ms;
    }
    return parts.filter((p) => p.length > 0).join(" ");
  };
}

import { degrade, film } from "./engine-trials";
import { spokenText } from "./fakes";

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

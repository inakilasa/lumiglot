import type { HeardWord } from "./text-search";
import { DEFAULT_VAD_OPTIONS, smoothActivity } from "./vad";

const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;

/**
 * Which audio to transcribe next (M7b-T6): fresh audio only (from the end of the previous
 * window), once it holds some speech, cut at a pause so words are not split.
 */
export interface TextWindowPolicy {
  /** Shortest window, and speech (VAD) it must hold. */
  minWindowMs: number;
  minSpeechMs: number;
  /** Longest window: older fresh audio is skipped (the newest words count most). */
  maxWindowMs: number;
  /** The window ends at the newest pause within this much of the newest frame, if any. */
  pauseSearchMs: number;
}

/** Tuned on the M7b-T6 bench (ADR-0006). */
export const DEFAULT_TEXT_WINDOWS: TextWindowPolicy = {
  minWindowMs: 3_000,
  minSpeechMs: 1_500,
  maxWindowMs: 10_000,
  pauseSearchMs: 1_000,
};

export interface WindowPick {
  fromMs: number;
  toMs: number;
}

/**
 * `frames`: raw VAD frames from `freshFromMs` to the newest frame (frame-aligned). Returns the
 * window to transcribe now, or undefined to wait for more speech.
 */
export function pickWindow(
  frames: Float32Array,
  freshFromMs: number,
  policy: TextWindowPolicy = DEFAULT_TEXT_WINDOWS,
): WindowPick | undefined {
  const nowMs = freshFromMs + frames.length * FRAME_MS;
  if (nowMs - freshFromMs < policy.minWindowMs) return undefined;
  const fromMs = Math.max(freshFromMs, nowMs - policy.maxWindowMs);
  const smooth = smoothActivity(frames);
  const first = Math.round((fromMs - freshFromMs) / FRAME_MS);
  let speech = 0;
  for (let f = first; f < smooth.length; f++) if ((smooth[f] ?? 0) >= 0.5) speech++;
  if (speech * FRAME_MS < policy.minSpeechMs) return undefined;
  const pause = newestPause(
    frames,
    Math.max(first, frames.length - policy.pauseSearchMs / FRAME_MS),
  );
  const toMs = pause === undefined ? nowMs : freshFromMs + pause * FRAME_MS;
  return { fromMs, toMs: toMs - fromMs >= policy.minWindowMs ? toMs : nowMs };
}

/** A pause is ≥ 100 ms of raw VAD frames below 0.5 (gaps inside words are shorter). */
const PAUSE_FRAMES = 5;

/** Frame boundary in the middle of the newest pause that starts at or after `from`. */
function newestPause(frames: Float32Array, from: number): number | undefined {
  let run = 0;
  for (let f = frames.length - 1; f >= from; f--) {
    if ((frames[f] ?? 1) < 0.5) run++;
    else if (run >= PAUSE_FRAMES) return f + 1 + Math.floor(run / 2);
    else run = 0;
  }
  return run >= PAUSE_FRAMES ? from + Math.floor(run / 2) : undefined;
}

/** Whisper gives no word times: spread the words over the window's speech frames in order. */
export function spreadWords(words: readonly string[], frames: Float32Array): HeardWord[] {
  const smooth = smoothActivity(frames);
  const speech: number[] = [];
  smooth.forEach((p, f) => {
    if (p >= 0.5) speech.push(f);
  });
  const windowMs = frames.length * FRAME_MS;
  return words.map((word, i) => {
    const share = (i + 0.5) / words.length;
    const frame = speech.length
      ? (speech[Math.min(speech.length - 1, Math.floor(share * speech.length))] ?? 0)
      : share * frames.length;
    return { word, beforeEndMs: windowMs - (frame + 0.5) * FRAME_MS };
  });
}

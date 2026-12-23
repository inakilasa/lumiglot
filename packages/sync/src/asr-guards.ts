/**
 * Guards for Moonshine's known weaknesses (ADR-0007). Moonshine decodes as long as it is allowed:
 * on noise, music or very short audio it may loop or invent fluent text. Whisper had a fixed cap
 * (96 tokens) because it always encodes 30 s; Moonshine's input is the window itself, so its
 * limits follow the window's length.
 */

import type { TextWindowPolicy } from "./text-windows";

const SAMPLE_RATE = 16_000;

/**
 * Moonshine's text windows (ADR-0007): its cost follows the audio, so shorter windows answer
 * sooner. Chosen on the tune part of the ADR-0006 bench (2 s of audio holding 1 s of speech,
 * at most 6 s; Whisper keeps 3 s / 1.5 s / 10 s).
 */
export const MOONSHINE_TEXT_WINDOWS: Partial<TextWindowPolicy> = {
  minWindowMs: 2_000,
  minSpeechMs: 1_000,
  maxWindowMs: 6_000,
};

/** Under this much audio Moonshine mostly invents words: the window is not transcribed. */
export const MOONSHINE_MIN_AUDIO_MS = 1_000;

/** The paper's heuristic (6 tokens per second of audio), with a floor and Whisper's ceiling. */
const TOKENS_PER_SECOND = 6;
const MIN_TOKENS = 6;
const MAX_TOKENS = 96;

/** Fast speech is ~3.5–4 words per second; more than this is invented or looping text. */
const MAX_WORDS_PER_SECOND = 5;
const SPARE_WORDS = 2;

/** Generation cap for `samples` of 16 kHz audio, or 0: too short to transcribe. */
export function moonshineTokenCap(samples: number): number {
  const seconds = samples / SAMPLE_RATE;
  if (seconds * 1000 < MOONSHINE_MIN_AUDIO_MS) return 0;
  return Math.min(MAX_TOKENS, Math.max(MIN_TOKENS, Math.ceil(seconds * TOKENS_PER_SECOND)));
}

const LOOP_REPEATS = 3;
const MAX_LOOP_WORDS = 6;

/** Keeps one copy of any run of 1–6 words repeated ≥ 3 times in a row ("you know you know you know"). */
export function collapseLoops(text: string): string {
  const words = text.split(/\s+/).filter((word) => word !== "");
  const key = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    const n = loopAt(words, i, key);
    if (n === 0) {
      out.push(words[i] ?? "");
      i += 1;
      continue;
    }
    out.push(...words.slice(i, i + n));
    i += n;
    while (sameRun(words, i - n, i, n, key)) i += n;
  }
  return out.join(" ");
}

/** Length of a run starting at `i` that repeats ≥ `LOOP_REPEATS` times, or 0. */
function loopAt(words: readonly string[], i: number, key: (w: string) => string): number {
  for (let n = 1; n <= MAX_LOOP_WORDS; n++) {
    let repeats = 1;
    while (sameRun(words, i, i + repeats * n, n, key)) repeats += 1;
    if (repeats >= LOOP_REPEATS) return n;
  }
  return 0;
}

function sameRun(
  words: readonly string[],
  a: number,
  b: number,
  n: number,
  key: (w: string) => string,
): boolean {
  if (b + n > words.length) return false;
  for (let k = 0; k < n; k++) if (key(words[a + k] ?? "") !== key(words[b + k] ?? "")) return false;
  return true;
}

/**
 * The transcript the engine may use: loops collapsed; "" (abstain) when there are still more words
 * than the audio can hold, the mark of invented text on noise or music.
 */
export function guardMoonshineText(text: string, samples: number): string {
  const collapsed = collapseLoops(text.trim());
  const words = collapsed.split(/\s+/).filter((word) => word !== "").length;
  const seconds = samples / SAMPLE_RATE;
  return words > seconds * MAX_WORDS_PER_SECOND + SPARE_WORDS ? "" : collapsed;
}

import { describe, expect, it } from "vitest";
import { ENGINE_SAMPLE_RATE } from "./engine-types";
import { Listener } from "./listener";
import { CLIPS, type ClipSpec, perfectAnswer, renderTrial, WRONG_LOCK_MS, wordy } from "./testing";
import { type TextLocateSetup, TextLocator } from "./text-locator";

// TextLocator on a real Listener: synthetic clip audio, the words of `wordy` (same timing).
const START_MS = 216_377;
const audio = renderTrial({ clip: CLIPS[0] as ClipSpec, startMs: START_MS, durationMs: 60_000 });
const words = perfectAnswer(wordy);
const CHUNK = ENGINE_SAMPLE_RATE / 10;
const NO_AGREEMENT = { agreement: { minBits: Number.POSITIVE_INFINITY } };

/** Feeds the clip; each window is answered `delayMs` of audio after it was cut. */
function run(setup: Partial<TextLocateSetup>, delayMs = 0) {
  const locator = new TextLocator({
    cues: wordy.cues,
    searchFromMs: 0,
    searchToMs: 3 * 3_600_000,
    ...setup,
  });
  const listener = new Listener({
    sampleRate: ENGINE_SAMPLE_RATE,
    cues: wordy.cues,
    searchFromMs: 0,
    searchToMs: 3 * 3_600_000,
    policy: {},
    maxAsrMs: locator.maxWindowMs,
  });
  let pending:
    | { window: NonNullable<ReturnType<TextLocator["nextWindow"]>>; dueMs: number }
    | undefined;
  let answers = 0;
  for (let at = 0; at < audio.length; at += CHUNK) {
    listener.push(audio.subarray(at, at + CHUNK));
    if (!pending) {
      const window = locator.nextWindow(listener);
      if (window) pending = { window, dueMs: listener.frameEndMs + delayMs };
    }
    if (!pending || listener.frameEndMs < pending.dueMs) continue;
    const { window } = pending;
    pending = undefined;
    answers++;
    const text = String(words({ fromMs: START_MS + window.fromMs, toMs: START_MS + window.toMs }));
    const { lock } = locator.answer(window, text, listener);
    if (lock) return { lock, answers };
  }
  return { lock: undefined, answers };
}

describe("TextLocator", () => {
  it("locks on the film time now, even when the words arrive 5 s late", () => {
    const { lock } = run(NO_AGREEMENT, 5_000);
    expect(lock).toBeDefined();
    const truth = START_MS + (lock?.atHeardMs ?? 0);
    expect(Math.abs((lock?.mediaEndMs ?? 0) - truth)).toBeLessThan(WRONG_LOCK_MS);
  });

  it("without the envelope, two windows are needed; near a rejection, three", () => {
    expect(run(NO_AGREEMENT).answers).toBe(2);
    const strict = run({ near: () => true });
    expect(strict.lock).toBeDefined();
    expect(strict.answers).toBeGreaterThanOrEqual(3);
  });

  it("never locks outside the search range", () => {
    expect(run({ searchFromMs: START_MS + 120_000 }).lock).toBeUndefined();
    expect(run({ searchToMs: START_MS - 30_000 }).lock).toBeUndefined();
  });
});

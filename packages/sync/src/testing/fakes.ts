import { type AudioSource, ENGINE_SAMPLE_RATE, type Transcriber } from "../engine-types";
import type { FilmPlan } from "./film";

/** A pretend mic over a rendered clip: chunked, optionally looping, records its lifecycle. */
export interface FakeAudioSource extends AudioSource {
  /** Chunks handed out so far. */
  pulled: number;
  /** The generator's `finally` ran (the "mic" was released). */
  released: boolean;
  /** The signal the engine passed to `stream`. */
  signal: AbortSignal | undefined;
}

export interface FakeSourceOptions {
  /** Samples per chunk (128 = one AudioWorklet quantum; larger keeps tests fast). */
  chunkSamples: number;
  /** Start again from the beginning at the end (an endless mic). */
  loop: boolean;
  /** Advanced by each chunk's duration: a wall clock that runs in step with the audio. */
  clock: FakeClock;
  /** Wait a macrotask before each chunk, like a real mic (lets timers and aborts run). */
  paced: boolean;
}

export class FakeClock {
  ms = 0;
  readonly now = (): number => this.ms;
}

export function fakeAudioSource(
  audio: Float32Array,
  options: Partial<FakeSourceOptions> = {},
): FakeAudioSource {
  const { chunkSamples = 4_000, loop = false, clock, paced = false } = options;
  const source: FakeAudioSource = {
    sampleRate: ENGINE_SAMPLE_RATE,
    pulled: 0,
    released: false,
    signal: undefined,
    async *stream(signal: AbortSignal) {
      source.signal = signal;
      try {
        for (let at = 0; !signal.aborted; at += chunkSamples) {
          if (at >= audio.length) {
            if (!loop || audio.length === 0) return;
            at = 0;
          }
          if (paced) await new Promise((resolve) => setTimeout(resolve, 0));
          const chunk = audio.slice(at, at + chunkSamples);
          if (clock) clock.ms += (chunk.length * 1000) / ENGINE_SAMPLE_RATE;
          source.pulled++;
          yield chunk;
        }
      } finally {
        source.released = true;
      }
    },
  };
  return source;
}

/** Where `pcm` starts inside `audio` (samples), by exact comparison; -1 if absent. */
function findOffset(audio: Float32Array, pcm: Float32Array): number {
  const probe = Math.min(32, pcm.length);
  for (let k = 0; k + pcm.length <= audio.length; k++) {
    let same = true;
    for (let i = 0; i < probe && same; i++) same = audio[k + i] === pcm[i];
    if (same) return k;
  }
  return -1;
}

/** Words actually spoken in `[fromMs, toMs)`: the part of each line whose speech falls inside. */
export function spokenText(film: FilmPlan, fromMs: number, toMs: number): string {
  const words: string[] = [];
  film.speech.forEach((span, i) => {
    if (span.endMs <= fromMs || span.startMs >= toMs) return;
    const line = (film.cues[i]?.text ?? "").split(" ");
    const length = span.endMs - span.startMs;
    const first = Math.floor((line.length * Math.max(0, fromMs - span.startMs)) / length);
    const last = Math.ceil((line.length * Math.min(length, toMs - span.startMs)) / length);
    words.push(...line.slice(first, last));
  });
  return words.join(" ");
}

/** Records every call; `answer` gets the media window the PCM came from (or undefined). */
export interface FakeTranscriber extends Transcriber {
  calls: { samples: number; language: string; mediaFromMs: number | undefined }[];
}

export type Answer = (window: { fromMs: number; toMs: number } | undefined) => string | Error;

/**
 * A transcriber that knows the clip: it locates the PCM inside `audio` (rendered from media
 * time `audioStartMs`) and lets `answer` decide what Whisper "heard".
 */
export function fakeTranscriber(
  audio: Float32Array,
  audioStartMs: number,
  answer: Answer,
  options: { hangUntilAborted?: boolean } = {},
): FakeTranscriber {
  const fake: FakeTranscriber = {
    calls: [],
    async transcribe(pcm, language, signal) {
      const offset = findOffset(audio, pcm);
      const fromMs = offset < 0 ? undefined : audioStartMs + (offset * 1000) / ENGINE_SAMPLE_RATE;
      fake.calls.push({ samples: pcm.length, language, mediaFromMs: fromMs });
      if (options.hangUntilAborted)
        await new Promise((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
        );
      const window =
        fromMs === undefined
          ? undefined
          : { fromMs, toMs: fromMs + (pcm.length * 1000) / ENGINE_SAMPLE_RATE };
      const text = answer(window);
      if (text instanceof Error) throw text;
      return text;
    },
  };
  return fake;
}

/** What a perfect ASR hears: the words spoken in the window. */
export const perfectAnswer =
  (film: FilmPlan): Answer =>
  (window) =>
    window ? spokenText(film, window.fromMs, window.toMs) : "";

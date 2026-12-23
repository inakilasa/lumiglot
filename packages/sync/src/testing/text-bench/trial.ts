import type { Cue } from "@lumiglot/core";
import {
  type AudioSource,
  ENGINE_SAMPLE_RATE,
  type LocateOptions,
  type LocateResult,
  type ProbeEvent,
  type Transcriber,
} from "../../engine-types";
import { SyncEngine } from "../../sync-engine";

/** Real-time mic over a clip: 100 ms chunks, and a clock (ms of audio handed out) to wait on. */
export class ClipMic implements AudioSource {
  readonly sampleRate = ENGINE_SAMPLE_RATE;
  heardMs = 0;
  private ended = false;
  private waiters: { atMs: number; wake: () => void }[] = [];

  constructor(private readonly audio: Float32Array) {}

  async *stream(signal: AbortSignal): AsyncIterable<Float32Array> {
    const step = ENGINE_SAMPLE_RATE / 10;
    for (let at = 0; at < this.audio.length && !signal.aborted; at += step) {
      const chunk = this.audio.slice(at, at + step);
      this.heardMs += (chunk.length * 1000) / ENGINE_SAMPLE_RATE;
      const due = this.waiters.filter((w) => w.atMs <= this.heardMs);
      this.waiters = this.waiters.filter((w) => w.atMs > this.heardMs);
      for (const w of due) w.wake();
      yield chunk;
    }
    this.ended = true; // the clip ended: nothing waits forever
    for (const w of this.waiters) w.wake();
  }

  /** Resolves once `ms` more audio has been heard (a transcription that takes that long). */
  after(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      if (this.ended) resolve();
      else this.waiters.push({ atMs: this.heardMs + ms, wake: resolve });
    });
  }
}

/** What the transcriber of a trial is asked: the window in test-film time (ms). */
export type Lookup = (fromMs: number, toMs: number) => string;

/** Audio time a transcription takes: fixed, or a function of the window's length (ms). */
export type Delay = number | ((windowMs: number) => number);

/** A transcriber that answers from `lookup` and takes `delay` of audio time per window. */
export function delayedTranscriber(
  mic: ClipMic,
  clip: Float32Array,
  clipStartMs: number,
  lookup: Lookup,
  delay: Delay,
): Transcriber & { calls: number } {
  const t = {
    calls: 0,
    async transcribe(pcm: Float32Array, _language: string, signal: AbortSignal) {
      t.calls++;
      const at = offsetOf(clip, pcm);
      const fromMs = clipStartMs + Math.round((at * 1000) / ENGINE_SAMPLE_RATE);
      const windowMs = Math.round((pcm.length * 1000) / ENGINE_SAMPLE_RATE);
      const text = lookup(fromMs, fromMs + windowMs);
      await mic.after(typeof delay === "number" ? delay : delay(windowMs), signal);
      return text;
    },
  };
  return t;
}

/** Where `pcm` was cut from `clip` (exact copy). */
function offsetOf(clip: Float32Array, pcm: Float32Array): number {
  const probe = Math.min(64, pcm.length);
  for (let k = 0; k + pcm.length <= clip.length; k++) {
    let same = true;
    for (let i = 0; i < probe && same; i++) same = clip[k + i] === pcm[i];
    if (same) return k;
  }
  throw new Error("window not cut from the clip");
}

export interface TrialSpec {
  /** Test-film audio and the trial's start in it (ms). */
  film: Float32Array;
  startMs: number;
  heardMs: number;
  cues: readonly Cue[];
  /** Film time of test-film time 0 in `cues`. */
  segmentAtMs: number;
  lookup?: Lookup;
  delayMs: Delay;
  options?: Partial<LocateOptions>;
  /** Probe events with the audio heard when they happened (decision time). */
  onProbe?: (event: ProbeEvent, nowMs: number) => void;
}

export interface TrialOutcome {
  result: LocateResult;
  /** Signed lock error (ms); undefined when undecided. */
  errorMs?: number;
}

export async function runTextTrial(spec: TrialSpec): Promise<TrialOutcome> {
  const from = Math.round((spec.startMs * ENGINE_SAMPLE_RATE) / 1000);
  const clip = spec.film.slice(from, from + Math.round((spec.heardMs * ENGINE_SAMPLE_RATE) / 1000));
  const mic = new ClipMic(clip);
  const transcriber =
    spec.lookup && delayedTranscriber(mic, clip, spec.startMs, spec.lookup, spec.delayMs);
  const engine = new SyncEngine({ audio: mic, ...(transcriber ? { transcriber } : {}) });
  const onProbe = spec.onProbe;
  const result = await engine.locate(spec.cues, {
    language: "en",
    budgetMs: 3_600_000,
    ...spec.options,
    ...(onProbe ? { probe: (e: ProbeEvent) => onProbe(e, mic.heardMs) } : {}),
  });
  if (result.kind !== "locked") return { result };
  const truth = spec.segmentAtMs + spec.startMs + result.heardMs;
  return { result, errorMs: result.mediaTimeMs - truth };
}

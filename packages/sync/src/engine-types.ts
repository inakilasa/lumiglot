import type { LockPolicyOptions } from "./lock-policy";
import type { TranscriptMatchOptions } from "./transcript-match";

/** Sample rate every port speaks: the VAD and Whisper both work on 16 kHz mono. */
export const ENGINE_SAMPLE_RATE = 16_000;

/**
 * The microphone (or tab audio), injected. `stream` yields 16 kHz mono PCM chunks in real
 * time until `signal` aborts, at which point it must release the mic. `signal` aborts as soon
 * as `locate` settles (lock, end, budget, cancel); the iterator's `return()` is then called
 * without waiting for it, so release the mic on `signal`, not only in `finally`.
 */
export interface AudioSource {
  readonly sampleRate: number;
  stream(signal: AbortSignal): AsyncIterable<Float32Array>;
}

/** On-device ASR (ADR-0004), injected: text of 16 kHz mono `pcm` in `language` (BCP 47). */
export interface Transcriber {
  transcribe(pcm: Float32Array, language: string, signal: AbortSignal): Promise<string>;
}

export interface SyncPorts {
  audio: AudioSource;
  /** Without it, ambiguous starts never lock: the engine keeps listening on the envelope. */
  transcriber?: Transcriber;
  /** Monotonic wall clock in ms (budget only). Default `performance.now`. */
  clock?: () => number;
}

export interface LocateOptions {
  /** Language of the film audio, passed to the transcriber. */
  language: string;
  signal?: AbortSignal;
  /**
   * Give up after this much wall time (ms): a timer, plus the injected `clock` checked on every
   * chunk. Stops the mic and any transcription (their `signal` aborts). At most 1 h.
   */
  budgetMs: number;
  /** Media time range where the film may be now. Default: 0 to the end of the last cue. */
  searchFromMs?: number;
  searchToMs?: number;
  /** ADR-0003 lock policy (defaults: `DEFAULT_LOCK_POLICY`). */
  policy?: Partial<LockPolicyOptions>;
  /** ASR window per attempt; the last one repeats (ADR-0004: 8 s, then 12 s). */
  asrWindowsMs?: readonly number[];
  /** ADR-0004 matcher thresholds (`windowMs` is set per attempt). */
  match?: Partial<Omit<TranscriptMatchOptions, "windowMs">>;
  /** Stop calling a transcriber that failed this many times in a row. */
  maxAsrErrors?: number;
  /** ASR score that locks from one window; weaker picks need a second window to agree. */
  strongAsrScore?: number;
}

export const DEFAULT_LOCATE_OPTIONS = {
  budgetMs: 180_000,
  asrWindowsMs: [8_000, 12_000],
  maxAsrErrors: 3,
  strongAsrScore: 0.8,
} as const;

export interface LocateStats {
  /** Audio heard (ms) when the engine stopped. */
  heardMs: number;
  /** Transcriptions started / failed. */
  asrCalls: number;
  asrErrors: number;
}

export type LocateResult =
  | (LocateStats & {
      kind: "locked";
      /** Media time (ms) of the newest audio heard, i.e. the film position now. */
      mediaTimeMs: number;
      /** `envelope`: margin passed the gate; `asr`: the transcript chose between peaks. */
      via: "envelope" | "asr";
      /** Of the stage that decided: envelope correlation + margin, or transcript score + margin. */
      confidence: { score: number; margin: number };
    })
  | (LocateStats & { kind: "undecided"; reason: "ended" | "budget" });

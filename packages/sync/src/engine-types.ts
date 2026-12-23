import type { RelocatedVia } from "./follow-types";
import type { LockPolicyOptions } from "./lock-policy";
import type { RejectedPosition, RejectionRule } from "./rejection";
import type { AgreementRule, TextLockRule, TextReason } from "./text-evidence";
import type { TextWindowPolicy } from "./text-windows";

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
  /**
   * Text windows this model works best with (ADR-0007: Moonshine's cost follows the audio, so it
   * takes shorter ones). `LocateOptions.textWindows` overrides it.
   */
  readonly windows?: Partial<TextWindowPolicy>;
}

export interface SyncPorts {
  audio: AudioSource;
  /** Without it, only the envelope locks (ADR-0003 gate); with it, the words lead (ADR-0006). */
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
  /**
   * Envelope margin a lock needs while a working transcriber is there (ADR-0006: the words
   * usually lock first, so a blind envelope lock may wait for clearer evidence). Without a
   * transcriber, or once it keeps failing, `policy.minMargin` applies.
   */
  modelMinMargin?: number;
  /** Text-first locate (ADR-0006): windows, lock rule, envelope agreement. Tests and benches. */
  textWindows?: Partial<TextWindowPolicy>;
  textRule?: Partial<TextLockRule>;
  agreement?: Partial<AgreementRule>;
  /** Stop calling a transcriber that failed this many times in a row. */
  maxAsrErrors?: number;
  /** On-device diagnostics observer (M7b-T3): levels, checkpoints, ASR answers, result. */
  probe?: SyncProbe;
  /**
   * "Identify again" (M7b-T5): the position the learner rejected. Near it (projected to now)
   * a lock needs stronger evidence (`rejectionRule`, default `DEFAULT_REJECTION_RULE`).
   */
  rejected?: RejectedPosition;
  rejectionRule?: Partial<RejectionRule>;
}

export const DEFAULT_LOCATE_OPTIONS = {
  budgetMs: 180_000,
  maxAsrErrors: 3,
  modelMinMargin: 0.2,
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
      /** `envelope`: margin passed the gate; `asr`: the words decided (ADR-0006). */
      via: "envelope" | "asr";
      /** Envelope: correlation + margin. Words: evidence and lead over the best rival, in bits. */
      confidence: { score: number; margin: number };
    })
  | (LocateStats & { kind: "undecided"; reason: "ended" | "budget" });

/**
 * Why the words did (`chosen`) or did not lock yet: too few different words matched, too little
 * evidence, another place in the film matches almost as well, or one window is not enough.
 */
export type AsrReason = TextReason;

/**
 * What `SyncEngine.locate` saw and decided, for the on-device diagnostics view (M7b-T3).
 * Numbers and short transcript text only: never audio. Nothing here leaves the device unless
 * the learner copies the report themselves.
 */
export type ProbeEvent =
  /** About once a second of audio: input level and share of frames the VAD heard as speech. */
  | { kind: "level"; heardMs: number; rmsDbfs: number; peakDbfs: number; speechShare: number }
  | ProbeCheckpoint
  | { kind: "asr-start"; heardMs: number; windowMs: number }
  | { kind: "asr-skipped"; heardMs: number; why: AsrSkip }
  | ProbeAsr
  | { kind: "asr-error"; heardMs: number; message: string }
  | { kind: "result"; result: LocateResult }
  /** While following: the follow loop moved the clock to another scene (`FollowEvent`). */
  | { kind: "relocated"; via: RelocatedVia; offsetMs: number; mediaTimeMs: number };

/** Why a checkpoint that wanted ASR did not get it. */
export type AsrSkip = "no-model" | "busy" | "failing" | "short-window";

/** One ADR-0003 checkpoint: the aligned window, its envelope peaks and the policy's decision. */
export interface ProbeCheckpoint {
  kind: "checkpoint";
  heardMs: number;
  /** Trailing audio aligned (ms). */
  windowMs: number;
  /** Share (0..1) of VAD frames of that window above 0.5. */
  speechShare: number;
  /** Envelope peaks, best first: film time at the window end and correlation. */
  candidates: { mediaEndMs: number; score: number }[];
  /** Best minus best rival; null when the aligner gave up (silence, no cues in range). */
  margin: number | null;
  minMargin: number;
  decision: "lock" | "listen" | "confirm";
  /** The best peak passed the normal gate but sits on the rejected position (M7b-T5). */
  held?: boolean;
}

/** A place in the film the words point to (ADR-0006), for the search view (M7b-T8). */
export interface ProbeCandidate {
  /** Film time at the end of the window just transcribed. */
  mediaEndMs: number;
  /** Evidence over all windows so far, how many windows and different words found here. */
  bits: number;
  windows: number;
  words: number;
  /** Newest matched words here and their cue index (capped). Untrusted text: render as text. */
  matches: { word: string; cue: number }[];
}

/** One transcribed window (ADR-0006): what was heard, the ranked places, the decision. */
export interface ProbeAsr {
  kind: "asr";
  /** Audio heard at the end of the window. */
  heardMs: number;
  windowMs: number;
  /** Start of what was transcribed, capped (`PROBE_TEXT_CHARS`). Shown as text only. */
  snippet: string;
  /** Folded words heard, in order (capped: 24 words of ≤ 24 characters). */
  heard: string[];
  /** Different words heard. */
  words: number;
  /** Best place's evidence and its lead over the best rival (bits). */
  score: number;
  margin: number;
  /** Best first (≤ 5). */
  candidates: ProbeCandidate[];
  reason: AsrReason;
  locked: boolean;
}

export type SyncProbe = (event: ProbeEvent) => void;

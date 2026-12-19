import type { Cue } from "@lumiglot/core";
import { envelopeCandidates } from "./align";
import {
  type AsrQuestion,
  asrStarts,
  decoyStarts,
  type PeakSnapshot,
  persistentPeaks,
} from "./asr-confirm";
import {
  alignWindowMs,
  DEFAULT_LOCK_POLICY,
  decideLock,
  type LockDecision,
  type LockPolicyOptions,
  nextCheckpointMs,
} from "./lock-policy";
import { TailBuffer } from "./tail-buffer";
import { DEFAULT_VAD_OPTIONS, SpeechDetector, smoothActivity } from "./vad";

const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;

export interface ListenerSetup {
  sampleRate: number;
  cues: readonly Cue[];
  /** Media range where the film may be now. */
  searchFromMs: number;
  searchToMs: number;
  policy: Partial<LockPolicyOptions>;
  /** Longest ASR window: how much PCM to keep. */
  maxAsrMs: number;
}

/** What a checkpoint found: an envelope lock, or a question for ASR (ambiguous peaks). */
export type Checkpoint =
  | { kind: "lock"; mediaEndMs: number; heardMs: number; score: number; margin: number }
  | {
      kind: "confirm";
      decision: Extract<LockDecision, { kind: "confirm" }>;
      alignedMs: number;
      /** Media end times (at this checkpoint) of candidates that were peaks last time too. */
      persistentEnds: number[];
    };

/**
 * The streaming half of `SyncEngine.locate`: VAD on every chunk, bounded buffers of VAD frames
 * (last aligned window) and PCM (last ASR window), and the ADR-0003 checkpoints. Synchronous.
 */
export class Listener {
  private readonly vad: SpeechDetector;
  private readonly frames: TailBuffer;
  private readonly pcm: TailBuffer;
  private readonly policy: LockPolicyOptions;
  private readonly frameSamples: number;
  private samples = 0;
  private nextCheckMs: number;
  private previousPeaks: PeakSnapshot | undefined;

  constructor(private readonly setup: ListenerSetup) {
    this.policy = { ...DEFAULT_LOCK_POLICY, ...setup.policy };
    this.nextCheckMs = nextCheckpointMs(0, this.policy);
    this.vad = new SpeechDetector(setup.sampleRate);
    this.frameSamples = Math.round((setup.sampleRate * FRAME_MS) / 1000);
    const windowMs = alignWindowMs(Number.MAX_SAFE_INTEGER, this.policy);
    this.frames = new TailBuffer(Math.ceil(windowMs / FRAME_MS) + 1);
    this.pcm = new TailBuffer(this.toSamples(setup.maxAsrMs) + this.frameSamples);
  }

  /** Audio heard so far (ms), including a partial VAD frame. */
  get heardMs(): number {
    return (this.samples * 1000) / this.setup.sampleRate;
  }

  /** Audio covered by complete VAD frames (ms): where envelope windows end. */
  private get frameEndMs(): number {
    return this.frames.total * FRAME_MS;
  }

  push(chunk: Float32Array): void {
    this.samples += chunk.length;
    this.pcm.push(chunk);
    this.frames.push(this.vad.push(chunk));
  }

  /** Runs the lock policy when a checkpoint was reached; undefined = keep listening. */
  check(): Checkpoint | undefined {
    const heard = this.frameEndMs;
    if (heard < this.nextCheckMs) return undefined;
    const windowFrames = Math.floor(alignWindowMs(heard, this.policy) / FRAME_MS);
    const alignedMs = windowFrames * FRAME_MS;
    const found = envelopeCandidates(
      smoothActivity(this.frames.tail(windowFrames)),
      this.setup.cues,
      {
        searchFromMs: Math.max(0, this.setup.searchFromMs - alignedMs),
        searchToMs: Math.max(0, this.setup.searchToMs - alignedMs),
        count: this.policy.maxCandidates,
        distanceMs: this.policy.candidateDistanceMs,
      },
    );
    const decision = decideLock(heard, found, this.policy);
    const peaks = {
      heardMs: heard,
      endsMs: (found?.candidates ?? []).map((c) => c.mediaStartMs + alignedMs),
    };
    const persistentEnds = persistentPeaks(this.previousPeaks, peaks);
    this.previousPeaks = peaks;
    // A caller may decline a lock and listen on (a narrowed search, M5-T4f): checkpoints go on.
    this.nextCheckMs =
      decision.kind === "lock" ? nextCheckpointMs(heard, this.policy) : decision.nextCheckMs;
    if (decision.kind === "lock")
      return {
        kind: "lock",
        mediaEndMs: decision.mediaStartMs + alignedMs,
        heardMs: heard,
        score: decision.score,
        margin: decision.margin,
      };
    if (decision.kind !== "confirm") return undefined;
    return { kind: "confirm", decision, alignedMs, persistentEnds };
  }

  /** The last `asrMs` of PCM up to the newest VAD frame, with the candidates shifted to it. */
  question(checkpoint: Extract<Checkpoint, { kind: "confirm" }>, asrMs: number): AsrQuestion {
    const partial = this.samples - this.frames.total * this.frameSamples;
    const wanted = this.toSamples(asrMs);
    const tail = this.pcm.tail(wanted + partial);
    const end = Math.max(0, tail.length - partial); // drop the partial frame after `frameEndMs`
    const pcm = tail.subarray(Math.max(0, end - wanted), end);
    const windowMs = (pcm.length * 1000) / this.setup.sampleRate;
    const starts = asrStarts(checkpoint.decision.candidates, checkpoint.alignedMs, windowMs);
    const { searchFromMs, searchToMs } = this.setup;
    const decoys = decoyStarts(searchFromMs - windowMs, searchToMs - windowMs, starts);
    const persistent = starts.filter((start) =>
      checkpoint.persistentEnds.some((end) => Math.abs(start + windowMs - end) < 1),
    );
    return { pcm, windowMs, starts, persistent, heardMs: this.frameEndMs, decoys };
  }

  private toSamples(ms: number): number {
    return Math.round((ms * this.setup.sampleRate) / 1000);
  }
}

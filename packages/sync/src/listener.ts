import type { Cue } from "@lumiglot/core";
import { type EnvelopeCandidates, envelopeCandidates } from "./align";
import {
  type AsrQuestion,
  asrStarts,
  decoyStarts,
  PEAK_PERSISTENCE_MS,
  type PeakSnapshot,
  persistentPeaks,
} from "./asr-confirm";
import type { ProbeCheckpoint, SyncProbe } from "./engine-types";
import {
  alignWindowMs,
  DEFAULT_LOCK_POLICY,
  decideLock,
  type LockDecision,
  type LockPolicyOptions,
  nextCheckpointMs,
} from "./lock-policy";
import { emit, LevelMeter } from "./probe";
import { type NearRejected, type RejectionRule, requiredMargin } from "./rejection";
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
  /** Diagnostics observer (levels and checkpoints). */
  probe?: SyncProbe;
  /** M7b-T5: peaks on the rejected position need the rule's stronger margin to lock. */
  rejection?: { near: NearRejected; rule: RejectionRule };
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
  private policy: LockPolicyOptions;
  private readonly frameSamples: number;
  private readonly meter: LevelMeter | undefined;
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
    this.meter = setup.probe ? new LevelMeter(setup.sampleRate) : undefined;
  }

  /** Changes the envelope gate from now on (the transcriber stopped working, ADR-0006). */
  setMinMargin(minMargin: number): void {
    this.policy = { ...this.policy, minMargin };
  }

  /** Audio heard so far (ms), including a partial VAD frame. */
  get heardMs(): number {
    return (this.samples * 1000) / this.setup.sampleRate;
  }

  /** Audio covered by complete VAD frames (ms): where envelope windows end. */
  get frameEndMs(): number {
    return this.frames.total * FRAME_MS;
  }

  /** Raw VAD frames from heard `fromMs` (frame-aligned, clipped to what is kept) to now. */
  vadSince(fromMs: number): Float32Array {
    return this.frames.tail(this.frames.total - Math.floor(fromMs / FRAME_MS));
  }

  /** PCM heard between `fromMs` and `toMs` (clipped to what is kept). */
  pcmBetween(fromMs: number, toMs: number): Float32Array {
    const from = this.toSamples(fromMs);
    const to = Math.min(this.samples, this.toSamples(toMs));
    const tail = this.pcm.tail(this.samples - from);
    return tail.subarray(0, Math.max(0, tail.length - (this.samples - to)));
  }

  /**
   * The envelope of the last `maxMs` heard, aligned over the search range or (`nearEndMs`)
   * only within `radiusMs` of a film position at the newest frame. Film time at the newest
   * frame of the best peak, and its margin; undefined when the aligner gives up.
   */
  envelopeNow(
    maxMs: number,
    near?: { endMs: number; radiusMs: number },
  ): { mediaEndMs: number; score: number; margin: number } | undefined {
    const windowFrames = Math.floor(Math.min(maxMs, this.frameEndMs) / FRAME_MS);
    const alignedMs = windowFrames * FRAME_MS;
    const range = near
      ? { from: near.endMs - near.radiusMs, to: near.endMs + near.radiusMs }
      : { from: this.setup.searchFromMs, to: this.setup.searchToMs };
    const found = envelopeCandidates(
      smoothActivity(this.frames.tail(windowFrames)),
      this.setup.cues,
      {
        searchFromMs: Math.max(0, range.from - alignedMs),
        searchToMs: Math.max(0, range.to - alignedMs),
        count: 1,
        distanceMs: this.policy.candidateDistanceMs,
      },
    );
    const best = found?.candidates[0];
    if (!found || !best) return undefined;
    return { mediaEndMs: best.mediaStartMs + alignedMs, score: best.score, margin: found.margin };
  }

  push(chunk: Float32Array): void {
    this.samples += chunk.length;
    this.pcm.push(chunk);
    const frames = this.vad.push(chunk);
    this.frames.push(frames);
    const reading = this.meter?.push(chunk, frames, this.heardMs);
    if (reading) emit(this.setup.probe, reading);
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
    const bestEnd = found?.candidates[0] && found.candidates[0].mediaStartMs + alignedMs;
    const decision = this.decide(heard, alignedMs, found, this.persisted(bestEnd, heard));
    if (this.setup.probe)
      emit(this.setup.probe, this.describe(heard, windowFrames, found, decision));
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

  /** The previous checkpoint's best peak, moved by the audio heard since, is `bestEnd`. */
  private persisted(bestEnd: number | undefined, heard: number): boolean {
    const previous = this.previousPeaks;
    const before = previous?.endsMs[0];
    if (bestEnd === undefined || before === undefined || !previous) return false;
    return Math.abs(before + heard - previous.heardMs - bestEnd) <= PEAK_PERSISTENCE_MS;
  }

  /** The ADR-0003 decision, with the stronger margin on a rejected position (M7b-T5). */
  private decide(
    heard: number,
    alignedMs: number,
    found: EnvelopeCandidates | undefined,
    persisted: boolean,
  ): LockDecision & { held?: boolean } {
    const rejection = this.setup.rejection;
    const plainMargin = (_: number, margin: number) => margin;
    const plain = decideLock(heard, found, this.policy, plainMargin, persisted);
    if (!rejection) return plain;
    const near = (start: number) => rejection.near(start + alignedMs, heard);
    const marginFor = (start: number, margin: number) =>
      requiredMargin(near(start), margin, rejection.rule);
    const decision = decideLock(heard, found, this.policy, marginFor, persisted);
    return plain.kind === "lock" && decision.kind !== "lock"
      ? { ...decision, held: true }
      : decision;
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

  private describe(
    heardMs: number,
    windowFrames: number,
    found: EnvelopeCandidates | undefined,
    decision: LockDecision & { held?: boolean },
  ): ProbeCheckpoint {
    const window = this.frames.tail(windowFrames);
    const speech = window.reduce((n, p) => (p > 0.5 ? n + 1 : n), 0);
    const alignedMs = windowFrames * FRAME_MS;
    return {
      kind: "checkpoint",
      heardMs,
      windowMs: alignedMs,
      speechShare: window.length ? speech / window.length : 0,
      candidates: (found?.candidates ?? []).map((c) => ({
        mediaEndMs: c.mediaStartMs + alignedMs,
        score: c.score,
      })),
      margin: found ? found.margin : null,
      minMargin: this.policy.minMargin,
      decision: decision.kind,
      ...(decision.held ? { held: true } : {}),
    };
  }

  private toSamples(ms: number): number {
    return Math.round((ms * this.setup.sampleRate) / 1000);
  }
}

import type { Cue } from "@lumiglot/core";
import { transcribeCapped } from "./asr-confirm";
import {
  type AsrSkip,
  ENGINE_SAMPLE_RATE,
  type LocateOptions,
  type LocateResult,
  type SyncPorts,
} from "./engine-types";
import { startFollow } from "./follow-run";
import type { FollowOptions, FollowSession } from "./follow-types";
import { type Checkpoint, Listener } from "./listener";
import { type ResolvedLocate, resolveLocateOptions } from "./locate-options";
import { DEFAULT_LOCK_POLICY } from "./lock-policy";
import { emit, PROBE_TEXT_CHARS } from "./probe";
import { DEFAULT_REJECTION_RULE, type NearRejected, nearRejected } from "./rejection";
import { chunkEvent, type StopEvent, stopEvents } from "./run-events";
import { TextLocator, type TextWindow } from "./text-locator";

type AsrOutcome = { text: string } | { error: unknown };

interface PendingAsr {
  window: TextWindow;
  outcome: Promise<AsrOutcome>;
}

type RunEvent =
  | { kind: "chunk"; chunk: IteratorResult<Float32Array> }
  | { kind: "asr"; outcome: AsrOutcome; window: TextWindow }
  | StopEvent;

/**
 * Finds the film position by listening (docs/ARCHITECTURE.md "Sync design (M5)"): streaming
 * VAD; with a transcriber, windows of fresh speech are transcribed one after another and their
 * words looked up over the whole track until one place is clearly ahead (ADR-0006); the
 * envelope refines that place, and locks on its own at the ADR-0003 checkpoints (with a
 * stricter gate while the words can decide). Nothing heard leaves the device.
 */
export class SyncEngine {
  constructor(private readonly ports: SyncPorts) {
    if (ports.audio.sampleRate !== ENGINE_SAMPLE_RATE)
      throw new RangeError("SyncEngine: audio must be 16 kHz mono");
  }

  /** Listens until a lock, the end of the audio or the budget. Rejects on `signal` abort. */
  locate(cues: readonly Cue[], options: LocateOptions): Promise<LocateResult> {
    const preferred = this.ports.transcriber?.windows;
    const withModel =
      preferred && !options.textWindows ? { ...options, textWindows: preferred } : options;
    return new LocateRun(this.ports, cues, resolveLocateOptions(cues, withModel)).run();
  }

  /**
   * Keeps the film position after a lock (M5-T4b): a media clock on the heard audio, a re-check
   * every `checkEveryMs` (offsets applied only past the dead-band when two agree), freeze on a
   * pause and resume on speech. A mismatch moves the clock only once the next re-check confirms
   * that position (M5-T4c); repeated mismatches report `lost`. With a transcriber and
   * `options.language`, the words heard decide sooner between the lock and a suspect, and undo
   * a false pause (M5-T4e).
   */
  follow(cues: readonly Cue[], options: FollowOptions): FollowSession {
    const clock = this.ports.clock ?? (() => performance.now());
    return startFollow({ ...this.ports, clock }, cues, options);
  }
}

class LocateRun {
  private readonly listener: Listener;
  private readonly text: TextLocator | undefined;
  private readonly stop = new AbortController();
  private readonly clock: () => number;
  private readonly startedAt: number;
  private pending: PendingAsr | undefined;
  private asrCalls = 0;
  private asrErrors = 0;
  private errorsInRow = 0;
  private readonly near: NearRejected | undefined;
  /** Envelope gate without a working transcriber. */
  private readonly blindMargin: number;

  constructor(
    private readonly ports: SyncPorts,
    cues: readonly Cue[],
    private readonly o: ResolvedLocate,
  ) {
    this.clock = ports.clock ?? (() => performance.now());
    this.startedAt = this.clock();
    const rule = { ...DEFAULT_REJECTION_RULE, ...o.rejectionRule };
    this.near = o.rejected && nearRejected(o.rejected, this.startedAt, rule.radiusMs);
    this.text = ports.transcriber && this.textLocator(cues);
    this.blindMargin = o.policy?.minMargin ?? DEFAULT_LOCK_POLICY.minMargin;
    const minMargin = this.text ? Math.max(this.blindMargin, o.modelMinMargin) : this.blindMargin;
    this.listener = new Listener({
      sampleRate: ports.audio.sampleRate,
      cues,
      searchFromMs: o.searchFromMs,
      searchToMs: o.searchToMs,
      policy: { ...o.policy, minMargin },
      maxAsrMs: this.text?.maxWindowMs ?? 1_000,
      ...(o.probe ? { probe: o.probe } : {}),
      ...(this.near ? { rejection: { near: this.near, rule } } : {}),
    });
  }

  private textLocator(cues: readonly Cue[]): TextLocator {
    const o = this.o;
    return new TextLocator({
      cues,
      searchFromMs: o.searchFromMs,
      searchToMs: o.searchToMs,
      ...(o.textRule ? { rule: o.textRule } : {}),
      ...(o.agreement ? { agreement: o.agreement } : {}),
      ...(o.textWindows ? { windows: o.textWindows } : {}),
      ...(this.near ? { near: this.near } : {}),
    });
  }

  async run(): Promise<LocateResult> {
    this.o.signal?.throwIfAborted();
    const stops = stopEvents(this.o.signal, this.o.budgetMs);
    let chunks: AsyncIterator<Float32Array> | undefined;
    let next: Promise<IteratorResult<Float32Array>> | undefined;
    try {
      chunks = this.ports.audio.stream(this.stop.signal)[Symbol.asyncIterator]();
      next = chunks.next();
      for (;;) {
        const event = await Promise.race([this.asrEvent(), stops.event, chunkEvent(next)]);
        if (event.kind === "chunk" && event.chunk.done) return await this.drain(stops.event);
        if (event.kind === "chunk") next = chunks.next();
        const result = this.handle(event);
        if (result) return result;
      }
    } finally {
      stops.dispose();
      this.stop.abort(); // the mic and a running transcription stop now
      next?.catch(() => undefined); // a source may reject its pending read on abort
      // Releasing the iterator is asynchronous (it may wait for that read): not awaited.
      chunks?.return?.().catch(() => undefined);
    }
  }

  /** Settles when the running transcription does; never when there is none. */
  private asrEvent(): Promise<RunEvent> {
    const pending = this.pending;
    if (!pending) return new Promise<RunEvent>(() => undefined);
    return pending.outcome.then((outcome) => ({ kind: "asr", outcome, window: pending.window }));
  }

  /** The source ended: a transcription still running may yet lock. */
  private async drain(stops: Promise<StopEvent>): Promise<LocateResult> {
    this.o.signal?.throwIfAborted();
    if (this.pending) {
      const result = this.handle(await Promise.race([this.asrEvent(), stops]));
      if (result) return result;
    }
    return this.undecided("ended");
  }

  /** Abort wins over anything that settled at the same time (then `locate` rejects). */
  private handle(event: RunEvent): LocateResult | undefined {
    const signal = this.o.signal;
    if (event.kind === "abort" || signal?.aborted) throw signal?.reason;
    if (event.kind === "budget") return this.undecided("budget");
    if (event.kind === "asr") return this.onAsr(event.outcome, event.window);
    if (event.chunk.done) return undefined;
    this.listener.push(event.chunk.value);
    const checkpoint = this.listener.check();
    if (checkpoint?.kind === "lock") return this.envelopeLock(checkpoint);
    if (checkpoint?.kind === "confirm" && !this.text) this.skipped("no-model");
    this.ask();
    return this.clock() - this.startedAt >= this.o.budgetMs ? this.undecided("budget") : undefined;
  }

  private envelopeLock(lock: Extract<Checkpoint, { kind: "lock" }>): LocateResult {
    return this.locked(lock.mediaEndMs, lock.heardMs, "envelope", lock.score, lock.margin);
  }

  /** Transcribes the next window of fresh speech, one at a time (ADR-0006). */
  private ask(): void {
    const transcriber = this.ports.transcriber;
    if (!transcriber || !this.text || this.pending || this.failing()) return;
    const window = this.text.nextWindow(this.listener);
    if (!window) return;
    this.asrCalls++;
    const windowMs = window.toMs - window.fromMs;
    emit(this.o.probe, { kind: "asr-start", heardMs: window.toMs, windowMs });
    const outcome = transcribeCapped(transcriber, window.pcm, this.o.language, this.stop.signal);
    this.pending = { window, outcome };
  }

  private failing(): boolean {
    return this.errorsInRow >= this.o.maxAsrErrors;
  }

  private skipped(why: AsrSkip): void {
    emit(this.o.probe, { kind: "asr-skipped", heardMs: this.listener.heardMs, why });
  }

  private onAsr(outcome: AsrOutcome, window: TextWindow): LocateResult | undefined {
    this.pending = undefined;
    if ("error" in outcome) {
      this.asrErrors++;
      this.errorsInRow++;
      const message = String(outcome.error).replace(/\s+/g, " ").slice(0, PROBE_TEXT_CHARS);
      emit(this.o.probe, { kind: "asr-error", heardMs: window.toMs, message });
      if (this.failing()) {
        this.listener.setMinMargin(this.blindMargin); // the words will not decide: envelope alone
        this.skipped("failing");
      }
      return undefined;
    }
    this.errorsInRow = 0;
    const answer = this.text?.answer(window, outcome.text, this.listener);
    if (!answer) return undefined;
    emit(this.o.probe, answer.probe);
    const lock = answer.lock;
    if (!lock) return undefined;
    return this.locked(lock.mediaEndMs, lock.atHeardMs, "asr", lock.bits, lock.marginBits);
  }

  /** `mediaEndMs` is the film time at `atHeardMs`; the film kept playing while we decided. */
  private locked(
    mediaEndMs: number,
    atHeardMs: number,
    via: "envelope" | "asr",
    score: number,
    margin: number,
  ): LocateResult {
    const heardMs = this.listener.heardMs;
    const mediaTimeMs = mediaEndMs + (heardMs - atHeardMs);
    return this.report({
      kind: "locked",
      mediaTimeMs,
      via,
      confidence: { score, margin },
      ...this.stats(),
    });
  }

  private undecided(reason: "ended" | "budget"): LocateResult {
    return this.report({ kind: "undecided", reason, ...this.stats() });
  }

  private report(result: LocateResult): LocateResult {
    emit(this.o.probe, { kind: "result", result });
    return result;
  }

  private stats() {
    return {
      heardMs: this.listener.heardMs,
      asrCalls: this.asrCalls,
      asrErrors: this.asrErrors,
    };
  }
}

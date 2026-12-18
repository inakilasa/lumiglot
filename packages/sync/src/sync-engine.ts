import type { Cue } from "@lumiglot/core";
import { ALIGN_LIMITS } from "./align";
import { type AsrPick, type AsrQuestion, answerAsr, corroborate } from "./asr-confirm";
import {
  DEFAULT_LOCATE_OPTIONS,
  ENGINE_SAMPLE_RATE,
  type LocateOptions,
  type LocateResult,
  type SyncPorts,
} from "./engine-types";
import { startFollow } from "./follow-run";
import type { FollowOptions, FollowSession } from "./follow-types";
import { type Checkpoint, Listener } from "./listener";

type Resolved = Required<Omit<LocateOptions, "signal" | "policy" | "match">> &
  Pick<LocateOptions, "signal" | "policy" | "match">;

type AsrOutcome = { text: string } | { error: unknown };

interface PendingAsr {
  question: AsrQuestion;
  outcome: Promise<AsrOutcome>;
}

type StopEvent = { kind: "abort" } | { kind: "budget" };
type RunEvent =
  | { kind: "chunk"; chunk: IteratorResult<Float32Array> }
  | { kind: "asr"; outcome: AsrOutcome; question: AsrQuestion }
  | StopEvent;

/** Longest listening budget (also keeps `setTimeout` far below its 2^31 ms limit). */
const MAX_BUDGET_MS = 3_600_000;
/** Shortest ASR window worth sending (shorter = too few words to judge). */
const MIN_ASR_MS = 2_000;
/** Transcripts are untrusted port output: cap what the O(heard × expected) matcher reads. */
const MAX_TRANSCRIPT_CHARS = 2_000;

function resolveOptions(cues: readonly Cue[], options: LocateOptions): Resolved {
  const lastEnd = cues.reduce((end, cue) => Math.max(end, cue.endMs), 0);
  const o = {
    ...DEFAULT_LOCATE_OPTIONS,
    searchFromMs: 0,
    searchToMs: lastEnd,
    ...options,
  };
  const range = o.searchToMs - o.searchFromMs;
  if (cues.length === 0) throw new RangeError("SyncEngine: no cues to align against");
  if (!(o.searchFromMs >= 0 && range >= 0 && range <= ALIGN_LIMITS.maxSearchMs))
    throw new RangeError("SyncEngine: search range must be ≥ 0, ascending and ≤ 6 h");
  if (!(o.budgetMs > 0 && o.budgetMs <= MAX_BUDGET_MS))
    throw new RangeError("SyncEngine: budgetMs must be > 0 and ≤ 1 h");
  if (!(o.asrWindowsMs.length > 0 && o.asrWindowsMs.every((w) => w > 0)))
    throw new RangeError("SyncEngine: asrWindowsMs must be > 0");
  return o;
}

/**
 * Finds the film position by listening (docs/ARCHITECTURE.md "Sync design (M5)"): streaming
 * VAD → envelope candidates at the ADR-0003 checkpoints → lock when the margin passes the gate,
 * else ask the transcriber which distant peak the words belong to (ADR-0004). Abstentions keep
 * it listening; nothing heard leaves the device (the ports are local).
 */
export class SyncEngine {
  constructor(private readonly ports: SyncPorts) {
    if (ports.audio.sampleRate !== ENGINE_SAMPLE_RATE)
      throw new RangeError("SyncEngine: audio must be 16 kHz mono");
  }

  /** Listens until a lock, the end of the audio or the budget. Rejects on `signal` abort. */
  locate(cues: readonly Cue[], options: LocateOptions): Promise<LocateResult> {
    const o = resolveOptions(cues, options);
    return new LocateRun(this.ports, cues, o).run();
  }

  /**
   * Keeps the film position after a lock (M5-T4b): a media clock on the heard audio, a re-check
   * every `checkEveryMs` (offsets applied only past the dead-band when two agree), freeze on a
   * pause and resume on speech. A mismatch moves the clock only once the next re-check confirms
   * that position (M5-T4c); repeated mismatches report `lost`.
   */
  follow(cues: readonly Cue[], options: FollowOptions): FollowSession {
    return startFollow(
      this.ports.audio,
      this.ports.clock ?? (() => performance.now()),
      cues,
      options,
    );
  }
}

class LocateRun {
  private readonly listener: Listener;
  private readonly stop = new AbortController();
  private readonly clock: () => number;
  private readonly startedAt: number;
  private pending: PendingAsr | undefined;
  private asrCalls = 0;
  private asrErrors = 0;
  private errorsInRow = 0;
  private weakPick: AsrPick | undefined;

  constructor(
    private readonly ports: SyncPorts,
    private readonly cues: readonly Cue[],
    private readonly o: Resolved,
  ) {
    this.clock = ports.clock ?? (() => performance.now());
    this.startedAt = this.clock();
    this.listener = new Listener({
      sampleRate: ports.audio.sampleRate,
      cues,
      searchFromMs: o.searchFromMs,
      searchToMs: o.searchToMs,
      policy: o.policy ?? {},
      maxAsrMs: Math.max(...o.asrWindowsMs),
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
    return pending.outcome.then((outcome) => ({
      kind: "asr",
      outcome,
      question: pending.question,
    }));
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
    if (event.kind === "asr") return this.onAsr(event.outcome, event.question);
    if (event.chunk.done) return undefined;
    this.listener.push(event.chunk.value);
    const checkpoint = this.listener.check();
    if (checkpoint?.kind === "lock") return this.envelopeLock(checkpoint);
    if (checkpoint?.kind === "confirm") this.ask(checkpoint);
    return this.clock() - this.startedAt >= this.o.budgetMs ? this.undecided("budget") : undefined;
  }

  private envelopeLock(lock: Extract<Checkpoint, { kind: "lock" }>): LocateResult {
    return this.locked(lock.mediaEndMs, lock.heardMs, "envelope", lock.score, lock.margin);
  }

  /** Starts a transcription unless one is running or the transcriber keeps failing. */
  private ask(checkpoint: Extract<Checkpoint, { kind: "confirm" }>): void {
    const transcriber = this.ports.transcriber;
    if (!transcriber || this.pending || this.errorsInRow >= this.o.maxAsrErrors) return;
    const windows = this.o.asrWindowsMs;
    const asrMs = windows[Math.min(this.asrCalls, windows.length - 1)] ?? 0;
    const question = this.listener.question(checkpoint, asrMs);
    if (question.windowMs < MIN_ASR_MS) return;
    this.asrCalls++;
    const outcome = Promise.resolve()
      .then(() => transcriber.transcribe(question.pcm, this.o.language, this.stop.signal))
      .then(
        (text): AsrOutcome => ({
          text: typeof text === "string" ? text.slice(0, MAX_TRANSCRIPT_CHARS) : "",
        }),
        (error: unknown): AsrOutcome => ({ error }),
      );
    this.pending = { question, outcome };
  }

  private onAsr(outcome: AsrOutcome, question: AsrQuestion): LocateResult | undefined {
    this.pending = undefined;
    if ("error" in outcome) {
      this.asrErrors++;
      this.errorsInRow++;
      return undefined;
    }
    this.errorsInRow = 0;
    const answer = answerAsr(question, outcome.text, this.cues, this.o.match);
    if (answer.mediaEndMs === null) return undefined; // abstain ≠ mismatch: keep listening
    const pick = { mediaEndMs: answer.mediaEndMs, heardMs: question.heardMs, score: answer.score };
    const { lock, pending } = corroborate(pick, this.weakPick, this.o.strongAsrScore);
    this.weakPick = pending;
    if (!lock) return undefined;
    return this.locked(answer.mediaEndMs, question.heardMs, "asr", answer.score, answer.margin);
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
    return { kind: "locked", mediaTimeMs, via, confidence: { score, margin }, ...this.stats() };
  }

  private undecided(reason: "ended" | "budget"): LocateResult {
    return { kind: "undecided", reason, ...this.stats() };
  }

  private stats() {
    return {
      heardMs: this.listener.heardMs,
      asrCalls: this.asrCalls,
      asrErrors: this.asrErrors,
    };
  }
}

function chunkEvent(next: Promise<IteratorResult<Float32Array>>): Promise<RunEvent> {
  return next.then((chunk) => ({ kind: "chunk", chunk }));
}

/**
 * Settles (never rejects) when `signal` aborts or the wall-clock budget runs out, even if no
 * audio arrives (a stalled mic, a hung transcriber). `dispose` clears the timer and listener.
 */
function stopEvents(
  signal: AbortSignal | undefined,
  budgetMs: number,
): { event: Promise<StopEvent>; dispose: () => void } {
  let onAbort: () => void = () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const event = new Promise<StopEvent>((resolve) => {
    onAbort = () => resolve({ kind: "abort" });
    signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => resolve({ kind: "budget" }), budgetMs);
  });
  const dispose = () => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  };
  return { event, dispose };
}

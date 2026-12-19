import type { Cue } from "@lumiglot/core";
import { transcribeCapped } from "./asr-confirm";
import type { AudioSource, Transcriber } from "./engine-types";
import type { AsrOutcome, FollowAsrQuestion } from "./follow-asr";
import { followSettings } from "./follow-settings";
import type { FollowEnd, FollowOptions, FollowSession } from "./follow-types";
import { LocatingFollower } from "./follower-locate";

type Event =
  | { kind: "chunk"; chunk: IteratorResult<Float32Array> }
  | { kind: "asr"; question: FollowAsrQuestion; outcome: AsrOutcome }
  | { kind: "failed"; error: unknown }
  | { kind: "abort" };

export interface FollowPorts {
  audio: AudioSource;
  clock: () => number;
  transcriber?: Transcriber;
}

/**
 * Starts following (validates options synchronously). The mic loop runs until the source ends
 * or `signal` aborts; then the mic's own signal aborts (and with it a running transcription)
 * and its iterator is released.
 */
export function startFollow(
  ports: FollowPorts,
  cues: readonly Cue[],
  options: FollowOptions,
): FollowSession {
  if (cues.length === 0) throw new RangeError("SyncEngine.follow: no cues to follow");
  const settings = followSettings(options);
  const asr = ports.transcriber && settings.language ? ports.transcriber : undefined;
  const follower = new LocatingFollower(ports.audio.sampleRate, cues, settings, asr !== undefined);
  const { clock } = ports;
  const end = (reason: FollowEnd["reason"]): FollowEnd => ({
    reason,
    heardMs: follower.heardMs,
    mediaTimeMs: follower.mediaTimeMs(clock()),
    corrections: follower.corrections,
    relocations: follower.relocations,
    pauses: follower.pauses,
    rateChanges: follower.rateChanges,
    rate: follower.rate,
    asrCalls: follower.asrCalls,
    asrErrors: follower.asrErrors,
    unpauses: follower.unpauses,
    searches: follower.searches,
  });
  const transcribe = asr && transcription(asr, settings.language ?? "");
  const done = run(ports.audio, clock, follower, transcribe, options.signal).then(end);
  return {
    mediaTimeMs: () => follower.mediaTimeMs(clock()),
    get paused() {
      return follower.paused;
    },
    done,
  };
}

type Transcribe = (question: FollowAsrQuestion, signal: AbortSignal) => Promise<Event>;

function transcription(transcriber: Transcriber, language: string): Transcribe {
  return (question, signal) =>
    transcribeCapped(transcriber, question.pcm, language, signal).then((outcome) => ({
      kind: "asr",
      question,
      outcome,
    }));
}

/**
 * Events of one run (chunks, transcriptions, abort) in arrival order. Each source settles into
 * it once, so a long session never piles reactions onto a promise that stays pending (a hung
 * transcription, the abort signal).
 */
class EventQueue {
  private readonly events: Event[] = [];
  private wake: (() => void) | undefined;

  push(event: Event): void {
    this.events.push(event);
    this.wake?.();
  }

  async next(): Promise<Event> {
    while (this.events.length === 0) await new Promise<void>((resolve) => (this.wake = resolve));
    this.wake = undefined;
    return this.events.shift() as Event;
  }
}

/** Asks the transcriber one question at a time; a newer question aborts an abandoned one. */
class AsrCalls {
  private stop: AbortController | undefined;

  constructor(
    private readonly transcribe: Transcribe | undefined,
    private readonly queue: EventQueue,
  ) {}

  start(question: FollowAsrQuestion | undefined): void {
    if (!question || !this.transcribe) return;
    this.stop?.abort(); // an abandoned (stale) transcription stops before the next one starts
    this.stop = new AbortController();
    this.transcribe(question, this.stop.signal).then((event) => this.queue.push(event));
  }

  abort(): void {
    this.stop?.abort();
  }
}

async function run(
  audio: AudioSource,
  clock: () => number,
  follower: LocatingFollower,
  transcribe: Transcribe | undefined,
  signal: AbortSignal | undefined,
): Promise<FollowEnd["reason"]> {
  if (signal?.aborted) return "stopped";
  const stop = new AbortController();
  const queue = new EventQueue();
  const asr = new AsrCalls(transcribe, queue);
  const onAbort = () => queue.push({ kind: "abort" });
  signal?.addEventListener("abort", onAbort, { once: true });
  let chunks: AsyncIterator<Float32Array> | undefined;
  let next: Promise<IteratorResult<Float32Array>> | undefined;
  try {
    chunks = audio.stream(stop.signal)[Symbol.asyncIterator]();
    for (;;) {
      if (!next) {
        next = chunks.next();
        next.then(
          (chunk) => queue.push({ kind: "chunk", chunk }),
          (error: unknown) => queue.push({ kind: "failed", error }),
        );
      }
      const event = await queue.next();
      if (event.kind === "abort" || signal?.aborted) return "stopped";
      if (event.kind === "failed") throw event.error; // the source failed: `done` rejects
      if (event.kind === "asr") follower.answer(event.question, event.outcome);
      else {
        next = undefined;
        if (event.chunk.done) return "ended";
        follower.push(event.chunk.value, clock());
      }
      asr.start(follower.takeQuestion());
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    stop.abort(); // the mic stops now, and a running transcription
    asr.abort();
    next?.catch(() => undefined); // a source may reject its pending read on abort
    chunks?.return?.().catch(() => undefined);
  }
}

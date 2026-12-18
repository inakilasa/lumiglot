import type { Cue } from "@lumiglot/core";
import { transcribeCapped } from "./asr-confirm";
import type { AudioSource, Transcriber } from "./engine-types";
import type { AsrOutcome, FollowAsrQuestion } from "./follow-asr";
import { followSettings } from "./follow-settings";
import type { FollowEnd, FollowOptions, FollowSession } from "./follow-types";
import { AsrFollower } from "./follower-asr";

type Event =
  | { kind: "chunk"; chunk: IteratorResult<Float32Array> }
  | { kind: "asr"; question: FollowAsrQuestion; outcome: AsrOutcome }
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
  const follower = new AsrFollower(ports.audio.sampleRate, cues, settings, asr !== undefined);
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

const never = new Promise<Event>(() => undefined);

async function run(
  audio: AudioSource,
  clock: () => number,
  follower: AsrFollower,
  transcribe: Transcribe | undefined,
  signal: AbortSignal | undefined,
): Promise<FollowEnd["reason"]> {
  if (signal?.aborted) return "stopped";
  const stop = new AbortController();
  const aborted = abortEvent(signal);
  let chunks: AsyncIterator<Float32Array> | undefined;
  let next: Promise<IteratorResult<Float32Array>> | undefined;
  let asr: Promise<Event> = never; // one transcription at a time
  let asrStop: AbortController | undefined;
  try {
    chunks = audio.stream(stop.signal)[Symbol.asyncIterator]();
    for (;;) {
      next ??= chunks.next();
      const chunk = next.then((c): Event => ({ kind: "chunk", chunk: c }));
      const event = await Promise.race([chunk, asr, aborted.event]);
      if (event.kind === "abort" || signal?.aborted) return "stopped";
      if (event.kind === "asr") {
        asr = never;
        follower.answer(event.question, event.outcome);
      } else {
        next = undefined;
        if (event.chunk.done) return "ended";
        follower.push(event.chunk.value, clock());
      }
      const question = follower.takeQuestion();
      if (!question || !transcribe) continue;
      asrStop?.abort(); // an abandoned (stale) transcription stops before the next one starts
      asrStop = new AbortController();
      asr = transcribe(question, asrStop.signal);
    }
  } finally {
    aborted.dispose();
    stop.abort(); // the mic stops now, and a running transcription
    asrStop?.abort();
    next?.catch(() => undefined); // a source may reject its pending read on abort
    chunks?.return?.().catch(() => undefined);
  }
}

function abortEvent(signal: AbortSignal | undefined): {
  event: Promise<Event>;
  dispose: () => void;
} {
  let onAbort: () => void = () => undefined;
  const event = new Promise<Event>((resolve) => {
    onAbort = () => resolve({ kind: "abort" });
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  return { event, dispose: () => signal?.removeEventListener("abort", onAbort) };
}

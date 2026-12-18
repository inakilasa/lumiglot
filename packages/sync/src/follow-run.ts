import type { Cue } from "@lumiglot/core";
import type { AudioSource } from "./engine-types";
import { followSettings } from "./follow-settings";
import type { FollowEnd, FollowOptions, FollowSession } from "./follow-types";
import { Follower } from "./follower";

type Event = { kind: "chunk"; chunk: IteratorResult<Float32Array> } | { kind: "abort" };

/**
 * Starts following (validates options synchronously). The mic loop runs until the source ends
 * or `signal` aborts; then the mic's own signal aborts and its iterator is released.
 */
export function startFollow(
  audio: AudioSource,
  clock: () => number,
  cues: readonly Cue[],
  options: FollowOptions,
): FollowSession {
  if (cues.length === 0) throw new RangeError("SyncEngine.follow: no cues to follow");
  const follower = new Follower(audio.sampleRate, cues, followSettings(options));
  const end = (reason: FollowEnd["reason"]): FollowEnd => ({
    reason,
    heardMs: follower.heardMs,
    mediaTimeMs: follower.mediaTimeMs(clock()),
    corrections: follower.corrections,
    relocations: follower.relocations,
    pauses: follower.pauses,
    rateChanges: follower.rateChanges,
    rate: follower.rate,
  });
  const done = run(audio, clock, follower, options.signal).then(end);
  return {
    mediaTimeMs: () => follower.mediaTimeMs(clock()),
    get paused() {
      return follower.paused;
    },
    done,
  };
}

async function run(
  audio: AudioSource,
  clock: () => number,
  follower: Follower,
  signal: AbortSignal | undefined,
): Promise<FollowEnd["reason"]> {
  if (signal?.aborted) return "stopped";
  const stop = new AbortController();
  const aborted = abortEvent(signal);
  let chunks: AsyncIterator<Float32Array> | undefined;
  let next: Promise<IteratorResult<Float32Array>> | undefined;
  try {
    chunks = audio.stream(stop.signal)[Symbol.asyncIterator]();
    for (;;) {
      next = chunks.next();
      const event = await Promise.race([
        next.then((chunk): Event => ({ kind: "chunk", chunk })),
        aborted.event,
      ]);
      if (event.kind === "abort" || signal?.aborted) return "stopped";
      if (event.chunk.done) return "ended";
      follower.push(event.chunk.value, clock());
    }
  } finally {
    aborted.dispose();
    stop.abort(); // the mic stops now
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

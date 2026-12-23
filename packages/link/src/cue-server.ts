import { CueAssembler, type CueAssembly, chunkCues } from "./cue-transfer.js";
import type { MessageOf, WireCue } from "./protocol.js";

/** A screen asks again for what is missing this often; the server answers each device as often. */
export const CUES_RETRY_MS = 10_000;
const MAX_REQUESTERS = 8;
const MAX_RETRY_MS = 5 * 60_000;

/** Holds the subtitles this device can give to screens (memory only, one track). */
export class CueServer {
  #track: string | null = null;
  #chunks: MessageOf<"cues">[] = [];
  readonly #servedAt = new Map<string, number>();

  provide(track: string, cues: readonly WireCue[]): void {
    this.#chunks = chunkCues(track, cues);
    this.#track = track;
    this.#servedAt.clear();
  }

  /** At most one answer per requesting device every 10 s: a looping peer cannot flood. */
  request(
    request: MessageOf<"cues?">,
    from: string,
    now: number,
    send: (chunk: MessageOf<"cues">) => void,
  ): void {
    if (request.track !== this.#track) return;
    if (now - (this.#servedAt.get(from) ?? Number.NEGATIVE_INFINITY) < CUES_RETRY_MS) return;
    if (this.#servedAt.size >= MAX_REQUESTERS) this.#servedAt.clear();
    this.#servedAt.set(from, now);
    const wanted = request.parts ? new Set(request.parts) : null;
    for (const chunk of this.#chunks) if (!wanted || wanted.has(chunk.part)) send(chunk);
  }
}

/**
 * Screen side: asks for the track the source announces, and asks again for the missing
 * chunks (after 10 s, longer while nobody answers) until it has them all (lost chunks, a provider that came later, a second
 * screen that asked at the same time).
 */
export class CueClient {
  #assembler: CueAssembler | null = null;
  #done: string | null = null;
  #askedAt = Number.NEGATIVE_INFINITY;
  #askedTrack: string | null = null;
  /** Grows while nobody answers (no device has the track), back to 10 s on progress. */
  #gap = CUES_RETRY_MS;

  /** The request to send now for `track`, if any. Call on each anchor and on each tick. */
  want(track: string | null, now: number): MessageOf<"cues?"> | null {
    if (!track || track === this.#done) return null;
    if (track === this.#askedTrack && now - this.#askedAt < this.#gap) return null;
    if (track === this.#askedTrack) this.#gap = Math.min(MAX_RETRY_MS, this.#gap * 2);
    else this.#gap = CUES_RETRY_MS;
    if (this.#assembler?.track !== track) this.#assembler = new CueAssembler(track);
    this.#askedAt = now;
    this.#askedTrack = track;
    const missing = this.#assembler.missing();
    return missing ? { t: "cues?", track, parts: missing } : { t: "cues?", track };
  }

  /** Someone (new) is there to answer: ask again at the next call, backoff reset. */
  retrySoon(): void {
    this.#askedAt = Number.NEGATIVE_INFINITY;
    this.#askedTrack = null;
    this.#gap = CUES_RETRY_MS;
  }

  /** A received chunk; null when it is not for the track being assembled. */
  chunk(message: MessageOf<"cues">): CueAssembly | null {
    if (this.#assembler?.track !== message.track) return null;
    const result = this.#assembler.add(message);
    this.#gap = CUES_RETRY_MS;
    if (result.status === "done") this.#done = message.track;
    if (result.status !== "partial") this.#assembler = null;
    return result;
  }
}

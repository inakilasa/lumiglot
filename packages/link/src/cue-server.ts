import { CueAssembler, type CueAssembly, chunkCues } from "./cue-transfer.js";
import type { MessageOf, WireCue } from "./protocol.js";

/** A screen asks again for what is missing this often; the server answers each device as often. */
export const CUES_RETRY_MS = 10_000;
const MAX_REQUESTERS = 8;
/** Chunks sent per tick (about a second): a big track reaches the relay in a few seconds. */
export const CHUNKS_PER_TICK = 4;
const MAX_RETRY_MS = 5 * 60_000;

/** Holds the subtitles this device can give to screens (memory only, one track). */
export class CueServer {
  #track: string | null = null;
  #chunks: MessageOf<"cues">[] = [];
  readonly #servedAt = new Map<string, number>();
  #queue: MessageOf<"cues">[] = [];

  /**
   * False when the track cannot be sent (too large or invalid). Screens that ask then get one
   * refusal chunk that every receiver already rejects ("bad-cue"), so they can say so.
   */
  provide(track: string, cues: readonly WireCue[]): boolean {
    let ok = true;
    try {
      this.#chunks = chunkCues(track, cues);
    } catch {
      ok = false;
      this.#chunks = [{ t: "cues", track, part: 0, parts: 1, cues: [{ s: 1, e: 0, text: "" }] }];
    }
    this.#track = track;
    this.#queue = [];
    this.#servedAt.clear();
    return ok;
  }

  /** The track being served, or null. */
  get track(): string | null {
    return this.#track;
  }

  /** Sends the next few queued chunks (call once per tick): the frames are paced, not a burst. */
  drain(send: (chunk: MessageOf<"cues">) => void, count = CHUNKS_PER_TICK): void {
    for (const chunk of this.#queue.splice(0, count)) send(chunk);
  }

  /**
   * At most one answer per requesting device every 10 s: a looping peer cannot flood. The
   * chunks are queued (the same chunk is never queued twice, as the room is a broadcast).
   */
  request(request: MessageOf<"cues?">, from: string, now: number): void {
    if (request.track !== this.#track) return;
    if (now - (this.#servedAt.get(from) ?? Number.NEGATIVE_INFINITY) < CUES_RETRY_MS) return;
    if (this.#servedAt.size >= MAX_REQUESTERS) this.#servedAt.clear();
    this.#servedAt.set(from, now);
    const wanted = request.parts ? new Set(request.parts) : null;
    for (const chunk of this.#chunks) {
      if (wanted && !wanted.has(chunk.part)) continue;
      if (!this.#queue.some((queued) => queued.part === chunk.part)) this.#queue.push(chunk);
    }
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

  /** Back to nothing known: this device leaves screen mode and its memory is cleared. */
  forget(): void {
    this.#assembler = null;
    this.#done = null;
    this.retrySoon();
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

/** Both sides of the subtitle transfer for one device (it may serve one film and show another). */
export class CueLink extends CueServer {
  readonly #client = new CueClient();
  #screen = false;

  get screen(): boolean {
    return this.#screen;
  }

  /** Only a subtitle screen asks for (and keeps) the track. True when the role changed. */
  setScreen(on: boolean): boolean {
    if (on === this.#screen) return false;
    this.#screen = on;
    this.#client.forget(); // entering starts clean, leaving drops what was assembled
    return true;
  }

  want(linked: boolean, track: string | null, now: number): MessageOf<"cues?"> | null {
    return this.#screen && linked ? this.#client.want(track, now) : null;
  }

  retrySoon(): void {
    this.#client.retrySoon();
  }

  chunk(message: MessageOf<"cues">): CueAssembly | null {
    return this.#screen ? this.#client.chunk(message) : null;
  }
}

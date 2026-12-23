import { chunkCues } from "./cue-transfer.js";
import type { MessageOf, WireCue } from "./protocol.js";

/** One answer per track every 10 s at most, whoever asks: a looping peer cannot flood. */
const SERVE_EVERY_MS = 10_000;

/** Holds the subtitles this device can give to screens (memory only, one track). */
export class CueServer {
  #track: string | null = null;
  #chunks: MessageOf<"cues">[] = [];
  #servedAt = Number.NEGATIVE_INFINITY;

  provide(track: string, cues: readonly WireCue[]): void {
    this.#chunks = chunkCues(track, cues);
    this.#track = track;
    this.#servedAt = Number.NEGATIVE_INFINITY;
  }

  request(track: string, now: number, send: (chunk: MessageOf<"cues">) => void): void {
    if (track !== this.#track || now - this.#servedAt < SERVE_EVERY_MS) return;
    this.#servedAt = now;
    for (const chunk of this.#chunks) send(chunk);
  }
}

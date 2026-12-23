import { utf8Length } from "./codec.js";
import { CHUNK_TARGET_BYTES, MAX_CUES, MAX_TRACK_BYTES } from "./limits.js";
import { type MessageOf, WireCue } from "./protocol.js";

/**
 * Subtitles for a screen travel inside the encrypted room, in chunks, from the device that
 * already has them (ADR-0009). The screen keeps them in memory only for this film.
 */
export function chunkCues(track: string, cues: readonly WireCue[]): MessageOf<"cues">[] {
  if (cues.length > MAX_CUES) throw new RangeError("too many cues");
  const groups: WireCue[][] = [];
  let current: WireCue[] = [];
  let size = 0;
  let total = 0;
  for (const cue of cues) {
    if (!WireCue.safeParse(cue).success || cue.e < cue.s) throw new RangeError("invalid cue");
    const cost = cueCost(cue);
    total += cost;
    if (total > MAX_TRACK_BYTES) throw new RangeError("track too large");
    if (current.length > 0 && (size + cost > CHUNK_TARGET_BYTES || current.length >= 2_000)) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(cue);
    size += cost;
  }
  groups.push(current);
  return groups.map((group, part) => ({
    t: "cues",
    track,
    part,
    parts: groups.length,
    cues: group,
  }));
}

export type CueAssembly =
  | { status: "partial"; received: number; parts: number }
  | { status: "done"; cues: WireCue[] }
  | { status: "rejected"; reason: "inconsistent" | "too-large" | "bad-cue" | "other-track" };

/** Receiver side: one track at a time; anything inconsistent drops the whole track. */
export class CueAssembler {
  readonly track: string;
  #parts: number | null = null;
  readonly #chunks = new Map<number, WireCue[]>();
  #cueCount = 0;
  #bytes = 0;

  constructor(track: string) {
    this.track = track;
  }

  /** Chunks still missing, or null before the first one told how many there are. */
  missing(): number[] | null {
    const parts = this.#parts;
    if (parts === null) return null;
    return Array.from({ length: parts }, (_, i) => i).filter((i) => !this.#chunks.has(i));
  }

  add(message: MessageOf<"cues">): CueAssembly {
    if (message.track !== this.track) return { status: "rejected", reason: "other-track" };
    if (this.#parts !== null && this.#parts !== message.parts) {
      return { status: "rejected", reason: "inconsistent" };
    }
    if (message.part >= message.parts) return { status: "rejected", reason: "inconsistent" };
    if (message.cues.some((cue) => cue.e < cue.s)) return { status: "rejected", reason: "bad-cue" };
    this.#parts = message.parts;
    if (!this.#chunks.has(message.part)) {
      this.#cueCount += message.cues.length;
      this.#bytes += message.cues.reduce((sum, cue) => sum + cueCost(cue), 0);
      if (this.#cueCount > MAX_CUES || this.#bytes > MAX_TRACK_BYTES) {
        return { status: "rejected", reason: "too-large" };
      }
      this.#chunks.set(message.part, message.cues);
    }
    if (this.#chunks.size < message.parts) {
      return { status: "partial", received: this.#chunks.size, parts: message.parts };
    }
    const cues = [...this.#chunks.entries()].sort(([a], [b]) => a - b).flatMap(([, c]) => c);
    return { status: "done", cues };
  }
}

function cueCost(cue: WireCue): number {
  return utf8Length(JSON.stringify(cue)) + 1;
}

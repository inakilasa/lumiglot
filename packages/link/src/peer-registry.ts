import { MAX_DEVICES } from "./limits.js";
import type { Role } from "./protocol.js";

/** Peers that stay silent this long are dropped (everyone pings every 2 minutes). */
export const PEER_SILENT_MS = 5 * 60_000;

export interface LivePeer {
  deviceId: string;
  session: string;
  roles: Role[];
  label: string;
  lastHeard: number;
}

/**
 * Who is live in the room. A sender session counts only after it echoed a challenge this
 * device made in its current session: recorded frames of an old session replayed by the
 * relay never count, even though they still decrypt.
 */
export class PeerRegistry {
  readonly #live = new Map<string, LivePeer>();
  readonly #challenges = new Map<string, string>();
  challenge: string;

  constructor(challenge: string) {
    this.challenge = challenge;
  }

  /** New local session: forget everyone, new challenge. */
  reset(challenge: string): void {
    this.#live.clear();
    this.#challenges.clear();
    this.challenge = challenge;
  }

  /** Returns true when the sender became live with this hello. */
  hello(peer: Omit<LivePeer, "lastHeard">, echo: string | undefined, now: number): boolean {
    if (echo !== this.challenge) return false;
    const known = this.#live.get(peer.deviceId);
    if (!known && this.#live.size >= MAX_DEVICES - 1) return false;
    this.#live.set(peer.deviceId, { ...peer, lastHeard: now });
    return !known || known.session !== peer.session;
  }

  /** Latest challenge each device announced: needed to prove ourselves to it again. */
  noteChallenge(deviceId: string, challenge: string): void {
    this.#challenges.delete(deviceId);
    this.#challenges.set(deviceId, challenge);
    if (this.#challenges.size > 16) {
      const oldest = this.#challenges.keys().next().value;
      if (oldest !== undefined) this.#challenges.delete(oldest);
    }
  }

  challengeOf(deviceId: string): string | undefined {
    return this.#challenges.get(deviceId);
  }

  /** Live means this exact sender session: a device that restarted must prove itself again. */
  isLive(deviceId: string, session: string): boolean {
    return this.#live.get(deviceId)?.session === session;
  }

  /** The live peer for a message, or null if this session is not (or no longer) live. */
  touch(deviceId: string, session: string, now: number): LivePeer | null {
    const peer = this.#live.get(deviceId);
    if (!peer || peer.session !== session) return null;
    peer.lastHeard = now;
    return peer;
  }

  remove(deviceId: string): void {
    this.#live.delete(deviceId);
  }

  /** Drops silent peers; returns the ids removed. */
  expire(now: number): string[] {
    const gone = [...this.#live.values()].filter((p) => now - p.lastHeard > PEER_SILENT_MS);
    for (const peer of gone) this.#live.delete(peer.deviceId);
    return gone.map((p) => p.deviceId);
  }

  get size(): number {
    return this.#live.size;
  }

  list(): LivePeer[] {
    return [...this.#live.values()];
  }
}

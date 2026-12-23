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
  /**
   * Sequence number of the hello that proved this session. Older frames of the session are
   * refused: after our own reconnection the replay windows are new, and a relay could
   * otherwise replay what this session sent before.
   */
  floor: number;
}

/**
 * Who is live in the room. A sender session counts only after it echoed a challenge this
 * device made in its current session: recorded frames of an old session replayed by the
 * relay never count, even though they still decrypt. Whenever a live session ends (replaced
 * by a newer session of its device, bye, silence) the challenge changes: its old proof can
 * never make it live again. Sessions already live stay live.
 */
export class PeerRegistry {
  readonly #live = new Map<string, LivePeer>();
  readonly #challenges = new Map<string, string>();
  readonly #newChallenge: () => string;
  challenge: string;

  constructor(newChallenge: () => string) {
    this.#newChallenge = newChallenge;
    this.challenge = newChallenge();
  }

  /** New local session: forget everyone, new challenge. */
  reset(): void {
    this.#live.clear();
    this.#challenges.clear();
    this.challenge = this.#newChallenge();
  }

  /** Returns true when the sender became live with this hello. */
  hello(peer: Omit<LivePeer, "lastHeard">, echo: string | undefined, now: number): boolean {
    if (echo !== this.challenge) return false;
    const known = this.#live.get(peer.deviceId);
    if (known?.session === peer.session) {
      known.lastHeard = now;
      return false;
    }
    if (!known && this.#live.size >= MAX_DEVICES - 1) return false;
    if (known) this.#rotate();
    this.#live.set(peer.deviceId, { ...peer, lastHeard: now });
    return true;
  }

  /** Voids every proof made so far; peers that are live stay live. */
  #rotate(): void {
    this.challenge = this.#newChallenge();
  }

  /**
   * Challenge of each sender session: needed to prove ourselves to it again. Keyed by session,
   * so a replayed hello of an old session cannot overwrite the current one.
   */
  noteChallenge(deviceId: string, session: string, challenge: string): void {
    const id = key(deviceId, session);
    this.#challenges.delete(id);
    this.#challenges.set(id, challenge);
    if (this.#challenges.size > 16) {
      // Replayed hellos of old sessions must not push out a live session's challenge.
      const victim = [...this.#challenges.keys()].find((k) => !this.#isLiveKey(k));
      if (victim !== undefined) this.#challenges.delete(victim);
    }
  }

  challengeOf(deviceId: string, session: string): string | undefined {
    return this.#challenges.get(key(deviceId, session));
  }

  #isLiveKey(id: string): boolean {
    return [...this.#live.values()].some((p) => key(p.deviceId, p.session) === id);
  }

  /** Live means this exact sender session: a device that restarted must prove itself again. */
  isLive(deviceId: string, session: string): boolean {
    return this.#live.get(deviceId)?.session === session;
  }

  /** The live peer for a message, or null if this session is not (or no longer) live. */
  touch(deviceId: string, session: string, seq: number, now: number): LivePeer | null {
    const peer = this.#live.get(deviceId);
    if (!peer || peer.session !== session || seq < peer.floor) return null;
    peer.lastHeard = now;
    return peer;
  }

  remove(deviceId: string): void {
    if (this.#live.delete(deviceId)) this.#rotate();
  }

  /** Drops silent peers; returns the ids removed. */
  expire(now: number): string[] {
    const gone = [...this.#live.values()].filter((p) => now - p.lastHeard > PEER_SILENT_MS);
    for (const peer of gone) this.#live.delete(peer.deviceId);
    if (gone.length > 0) this.#rotate();
    return gone.map((p) => p.deviceId);
  }

  get size(): number {
    return this.#live.size;
  }

  list(): LivePeer[] {
    return [...this.#live.values()];
  }
}

/** Ids are base64url, so "." cannot occur inside them. */
function key(deviceId: string, session: string): string {
  return `${deviceId}.${session}`;
}

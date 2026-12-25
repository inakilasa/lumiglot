import { ClockOffset, type OffsetEstimate } from "./clock-offset.js";
import { randomId } from "./crypto.js";
import { PING_BURST, PING_BURST_GAP_MS, PING_EVERY_MS } from "./limits.js";
import type { LinkPeer } from "./peer.js";
import type { MessageOf } from "./protocol.js";

const MAX_OUTSTANDING = 32;
/** A ping unanswered this long: the peer may not count us as live (our hello was lost). */
const STALL_MS = 3_000;
const RECOVER_FIRST_GAP_MS = 3_000;
const RECOVER_MAX_GAP_MS = 60_000;
/** After proving ourselves again, the pings wait this long so the hello arrives first. */
const RECOVER_SETTLE_MS = 1_000;

/**
 * Clock offsets to other devices. A burst of pings when a peer becomes live (or after a
 * reconnection), then one every two minutes, only to the source: never a tick per second.
 */
export class ClockPinger {
  readonly #offsets = new Map<string, ClockOffset>();
  readonly #outstanding = new Map<string, { to: string; t0: number }>();
  #nextAt = 0;
  #burstLeft = 0;
  /**
   * Target → when its oldest unanswered ping was sent (`since`) and when we last tried again,
   * only until its first answer: a pong proves the target counts us as live, so later lost
   * pings never cost extra frames.
   */
  readonly #waiting = new Map<string, { since: number; tried: number }>();
  readonly #answered = new Set<string>();
  #recoverAt = 0;
  #recoverGap = RECOVER_FIRST_GAP_MS;

  estimate(deviceId: string, now: number): OffsetEstimate | null {
    return this.#offsets.get(deviceId)?.estimate(now) ?? null;
  }

  /** Reconnection or wake-up: the local clock may have paused or jumped; measure again. */
  reset(): void {
    for (const offset of this.#offsets.values()) offset.reset();
    this.#outstanding.clear();
    this.#waiting.clear();
    this.#answered.clear();
    this.#recoverAt = 0;
    this.#recoverGap = RECOVER_FIRST_GAP_MS;
  }

  burst(now: number): void {
    this.#burstLeft = PING_BURST;
    this.#nextAt = now;
  }

  /** That device (re)joined in a new session: it has to answer again before we trust it. */
  rejoined(deviceId: string): void {
    this.#answered.delete(deviceId);
    this.#waiting.delete(deviceId);
    this.#recoverAt = 0;
    this.#recoverGap = RECOVER_FIRST_GAP_MS;
  }

  /**
   * Targets whose pings went unanswered (M7c-T8): the caller proves itself to them again, and
   * a new burst follows shortly. Backs off 3 s → 60 s; any answer (or `reset`) ends it.
   */
  stalled(now: number, targets: string[]): string[] {
    if (now < this.#recoverAt) return [];
    const stalled = targets.filter((to) => now - (this.#waiting.get(to)?.tried ?? now) >= STALL_MS);
    if (stalled.length === 0) return [];
    for (const to of stalled) {
      const waiting = this.#waiting.get(to);
      if (waiting) waiting.tried = now;
    }
    this.#recoverAt = now + this.#recoverGap;
    this.#recoverGap = Math.min(RECOVER_MAX_GAP_MS, this.#recoverGap * 2);
    this.burst(now + RECOVER_SETTLE_MS);
    return stalled;
  }

  /** How long the longest-waiting of `targets` has not answered our first pings (0 = none). */
  unansweredFor(now: number, targets: string[]): number {
    const since = targets.map((to) => this.#waiting.get(to)?.since ?? now);
    return Math.max(0, ...since.map((t) => now - t));
  }

  /** Pings due now (each with a fresh random id). */
  due(now: number, targets: string[], newId: () => string): MessageOf<"ping">[] {
    // A target we stopped pinging starts afresh if it becomes one again.
    for (const to of this.#waiting.keys()) if (!targets.includes(to)) this.#waiting.delete(to);
    if (now < this.#nextAt || targets.length === 0) return [];
    const pings = targets.map((to) => {
      const id = newId();
      if (!this.#answered.has(to) && !this.#waiting.has(to))
        this.#waiting.set(to, { since: now, tried: now });
      if (this.#waiting.size > MAX_OUTSTANDING) this.#waiting.clear();
      this.#outstanding.set(id, { to, t0: now });
      if (this.#outstanding.size > MAX_OUTSTANDING) {
        const oldest = this.#outstanding.keys().next().value;
        if (oldest !== undefined) this.#outstanding.delete(oldest);
      }
      return { t: "ping", id, to, t0: now } as const;
    });
    this.#burstLeft = Math.max(0, this.#burstLeft - 1);
    this.#nextAt = now + (this.#burstLeft > 0 ? PING_BURST_GAP_MS : PING_EVERY_MS);
    return pings;
  }

  /** Accepts only answers to our own outstanding pings, from the device we asked. */
  pong(message: MessageOf<"pong">, from: string, self: string, now: number): boolean {
    const sent = this.#outstanding.get(message.id);
    if (!sent || sent.to !== from || message.to !== self || sent.t0 !== message.t0) return false;
    this.#outstanding.delete(message.id);
    this.#waiting.delete(from);
    if (this.#answered.size >= MAX_OUTSTANDING) this.#answered.clear();
    this.#answered.add(from);
    this.#recoverGap = RECOVER_FIRST_GAP_MS;
    let offset = this.#offsets.get(from);
    if (!offset) {
      offset = new ClockOffset();
      this.#offsets.set(from, offset);
    }
    offset.add({ t0: message.t0, t1: message.t1, t2: message.t2, t3: now });
    return true;
  }
}

/**
 * One tick of clock pings. A live target that never answered gets our proof again (M7c-T8);
 * one that is no longer live (a source gone quiet) is only pinged, never re-proven.
 */
export function pingRound(clocks: ClockPinger, peer: LinkPeer, targets: string[], now: number) {
  const live = new Set(peer.peers.list().map((p) => p.deviceId));
  for (const to of clocks.stalled(
    now,
    targets.filter((t) => live.has(t)),
  ))
    peer.reprove(to);
  const newId = () => randomId(peer.config.random);
  for (const ping of clocks.due(now, targets, newId)) void peer.send(ping);
}

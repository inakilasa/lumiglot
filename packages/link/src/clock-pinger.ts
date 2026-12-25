import { ClockOffset, type OffsetEstimate } from "./clock-offset.js";
import { randomId } from "./crypto.js";
import { PING_BURST, PING_BURST_GAP_MS, PING_EVERY_MS } from "./limits.js";
import type { LinkPeer } from "./peer.js";
import type { MessageOf } from "./protocol.js";

const MAX_OUTSTANDING = 32;
/** A ping unanswered this long: the peer may not count us as live (our hello was lost). */
const STALL_MS = 3_000;
const RECOVER_MAX_GAP_MS = 60_000;
/** Then we stop trying that target until it rejoins (a peer that really left expires anyway). */
const RECOVER_MAX_TRIES = 8;
/** After proving ourselves again, the pings wait this long so the hello arrives first. */
const RECOVER_SETTLE_MS = 1_000;

/**
 * A target that has not answered since it became live (M7c-T8): when its first unanswered
 * ping left (`since`), its own backoff, and the retry pings still to send to it alone.
 */
interface Waiting {
  since: number;
  tried: number;
  gap: number;
  tries: number;
  left: number;
  nextAt: number;
}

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
   * Only until a target's first answer: a pong proves it counts us as live, so later lost
   * pings never cost extra frames. Per target: one mute peer never delays or speeds up another.
   */
  readonly #waiting = new Map<string, Waiting>();
  readonly #answered = new Set<string>();

  estimate(deviceId: string, now: number): OffsetEstimate | null {
    return this.#offsets.get(deviceId)?.estimate(now) ?? null;
  }

  /** Reconnection or wake-up: the local clock may have paused or jumped; measure again. */
  reset(): void {
    for (const offset of this.#offsets.values()) offset.reset();
    this.#outstanding.clear();
    this.#waiting.clear();
    this.#answered.clear();
  }

  burst(now: number): void {
    this.#burstLeft = PING_BURST;
    this.#nextAt = now;
  }

  /** That device (re)joined in a new session: it has to answer again before we trust it. */
  rejoined(deviceId: string): void {
    this.#answered.delete(deviceId);
    this.#waiting.delete(deviceId);
  }

  /**
   * Targets whose pings went unanswered (M7c-T8): the caller proves itself to each again, and
   * a few pings to that target alone follow. Per target: 3 s, then 3, 6, 12… up to 60 s, at
   * most 8 times; only its own answer (or `rejoined`, `reset`) ends it.
   */
  stalled(now: number, targets: string[]): string[] {
    return targets.filter((to) => {
      const w = this.#waiting.get(to);
      if (!w || w.tries >= RECOVER_MAX_TRIES || now - w.tried < w.gap) return false;
      w.tries++;
      w.tried = now;
      w.gap = Math.min(RECOVER_MAX_GAP_MS, STALL_MS * 2 ** (w.tries - 1));
      w.left = PING_BURST;
      w.nextAt = now + RECOVER_SETTLE_MS;
      return true;
    });
  }

  /** How long the longest-waiting of `targets` has not answered our first pings (0 = none). */
  unansweredFor(now: number, targets: string[]): number {
    const since = targets.map((to) => this.#waiting.get(to)?.since ?? now);
    return Math.max(0, ...since.map((t) => now - t));
  }

  /** Pings due now (each with a fresh random id): the regular ones, then retries. */
  due(now: number, targets: string[], newId: () => string): MessageOf<"ping">[] {
    // A target we stopped pinging starts afresh if it becomes one again.
    for (const to of this.#waiting.keys()) if (!targets.includes(to)) this.#waiting.delete(to);
    const regular = now >= this.#nextAt && targets.length > 0;
    if (regular) {
      this.#burstLeft = Math.max(0, this.#burstLeft - 1);
      this.#nextAt = now + (this.#burstLeft > 0 ? PING_BURST_GAP_MS : PING_EVERY_MS);
    }
    return targets.flatMap((to) => {
      const retry = this.#retryDue(to, now);
      return regular || retry ? [this.#ping(to, now, newId())] : [];
    });
  }

  #retryDue(to: string, now: number): boolean {
    const w = this.#waiting.get(to);
    if (!w || w.left === 0 || now < w.nextAt) return false;
    w.left--;
    w.nextAt = now + PING_BURST_GAP_MS;
    return true;
  }

  #ping(to: string, now: number, id: string): MessageOf<"ping"> {
    if (!this.#answered.has(to) && !this.#waiting.has(to)) {
      const fresh = { since: now, tried: now, gap: STALL_MS, tries: 0, left: 0, nextAt: 0 };
      this.#waiting.set(to, fresh);
    }
    if (this.#waiting.size > MAX_OUTSTANDING) this.#waiting.clear();
    this.#outstanding.set(id, { to, t0: now });
    if (this.#outstanding.size > MAX_OUTSTANDING) {
      const oldest = this.#outstanding.keys().next().value;
      if (oldest !== undefined) this.#outstanding.delete(oldest);
    }
    return { t: "ping", id, to, t0: now };
  }

  /** Accepts only answers to our own outstanding pings, from the device we asked. */
  pong(message: MessageOf<"pong">, from: string, self: string, now: number): boolean {
    const sent = this.#outstanding.get(message.id);
    if (!sent || sent.to !== from || message.to !== self || sent.t0 !== message.t0) return false;
    this.#outstanding.delete(message.id);
    this.#waiting.delete(from);
    if (this.#answered.size >= MAX_OUTSTANDING) this.#answered.clear();
    this.#answered.add(from);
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
  const mute = clocks.stalled(
    now,
    targets.filter((t) => live.has(t)),
  );
  for (const to of mute) peer.reprove(to);
  const newId = () => randomId(peer.config.random);
  for (const ping of clocks.due(now, targets, newId)) void peer.send(ping);
}

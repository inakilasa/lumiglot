import { ClockOffset, type OffsetEstimate } from "./clock-offset.js";
import { PING_BURST, PING_BURST_GAP_MS, PING_EVERY_MS } from "./limits.js";
import type { MessageOf } from "./protocol.js";

const MAX_OUTSTANDING = 32;

/**
 * Clock offsets to other devices. A burst of pings when a peer becomes live (or after a
 * reconnection), then one every two minutes, only to the source: never a tick per second.
 */
export class ClockPinger {
  readonly #offsets = new Map<string, ClockOffset>();
  readonly #outstanding = new Map<string, { to: string; t0: number }>();
  #nextAt = 0;
  #burstLeft = 0;

  estimate(deviceId: string, now: number): OffsetEstimate | null {
    return this.#offsets.get(deviceId)?.estimate(now) ?? null;
  }

  /** Reconnection or wake-up: the local clock may have paused or jumped; measure again. */
  reset(): void {
    for (const offset of this.#offsets.values()) offset.reset();
    this.#outstanding.clear();
  }

  burst(now: number): void {
    this.#burstLeft = PING_BURST;
    this.#nextAt = now;
  }

  /** Pings due now (each with a fresh random id). */
  due(now: number, targets: string[], newId: () => string): MessageOf<"ping">[] {
    if (now < this.#nextAt || targets.length === 0) return [];
    const pings = targets.map((to) => {
      const id = newId();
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
    let offset = this.#offsets.get(from);
    if (!offset) {
      offset = new ClockOffset();
      this.#offsets.set(from, offset);
    }
    offset.add({ t0: message.t0, t1: message.t1, t2: message.t2, t3: now });
    return true;
  }
}

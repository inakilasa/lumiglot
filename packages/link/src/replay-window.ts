import { REPLAY_WINDOW } from "./limits.js";

/**
 * Sliding window of accepted sequence numbers for one sender session (like IPsec/DTLS).
 * Accepts each number once; numbers older than the window are refused, so reordering inside
 * the window is fine and a replayed frame never takes effect twice.
 */
export class ReplayWindow {
  #highest = -1;
  readonly #seen = new Set<number>();

  /** True the first time `seq` is offered (and it is not too old), false afterwards. */
  accept(seq: number): boolean {
    if (seq <= this.#highest - REPLAY_WINDOW || this.#seen.has(seq)) return false;
    this.#seen.add(seq);
    if (seq > this.#highest) {
      this.#highest = seq;
      for (const old of this.#seen) if (old <= seq - REPLAY_WINDOW) this.#seen.delete(old);
    }
    return true;
  }
}

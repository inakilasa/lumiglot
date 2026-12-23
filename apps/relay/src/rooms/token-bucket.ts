/** Classic token bucket: `size` tokens at most, refilled at `perSecond`. Starts full. */
export class TokenBucket {
  readonly #size: number;
  readonly #perMs: number;
  #tokens: number;
  #at: number;

  constructor(size: number, perSecond: number, now: number) {
    this.#size = size;
    this.#perMs = perSecond / 1_000;
    this.#tokens = size;
    this.#at = now;
  }

  /** Takes `cost` tokens if there are enough; false (and nothing taken) otherwise. */
  take(cost: number, now: number): boolean {
    const elapsed = Math.max(0, now - this.#at);
    this.#tokens = Math.min(this.#size, this.#tokens + elapsed * this.#perMs);
    this.#at = now;
    if (cost > this.#tokens) return false;
    this.#tokens -= cost;
    return true;
  }
}

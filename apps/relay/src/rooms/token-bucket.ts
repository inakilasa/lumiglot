/** What a bucket needs to resume after the Durable Object hibernated. */
export interface BucketState {
  tokens: number;
  at: number;
}

/** Classic token bucket: `size` tokens at most, refilled at `perSecond`. */
export class TokenBucket {
  readonly #size: number;
  readonly #perMs: number;
  #tokens: number;
  #at: number;

  /** Starts with `saved` (after a wake), else with `initial` tokens (default: full). */
  constructor(size: number, perSecond: number, now: number, saved?: BucketState, initial = size) {
    this.#size = size;
    this.#perMs = perSecond / 1_000;
    this.#tokens = Math.min(size, Math.max(0, saved ? saved.tokens : initial));
    this.#at = saved ? Math.min(now, saved.at) : now;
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

  state(): BucketState {
    return { tokens: this.#tokens, at: this.#at };
  }
}

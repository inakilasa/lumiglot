/**
 * Keeps only the last `capacity` values of a stream (mic PCM, VAD frames) in a fixed-size
 * ring, so listening for minutes never grows memory. `tail(n)` copies the newest n values.
 */
export class TailBuffer {
  private readonly ring: Float32Array;
  private written = 0;

  constructor(readonly capacity: number) {
    if (!(Number.isInteger(capacity) && capacity > 0))
      throw new RangeError("TailBuffer: capacity must be a positive integer");
    this.ring = new Float32Array(capacity);
  }

  /** Values pushed since creation (not capped). */
  get total(): number {
    return this.written;
  }

  push(values: ArrayLike<number>): void {
    // Only the last `capacity` values of a large chunk can survive.
    const skip = Math.max(0, values.length - this.capacity);
    this.written += skip;
    for (let i = skip; i < values.length; i++) {
      this.ring[this.written % this.capacity] = values[i] ?? 0;
      this.written++;
    }
  }

  /** The newest `min(n, available)` values, oldest first. */
  tail(n: number): Float32Array {
    const count = Math.max(0, Math.min(Math.floor(n), this.capacity, this.written));
    const out = new Float32Array(count);
    const start = this.written - count;
    for (let i = 0; i < count; i++) out[i] = this.ring[(start + i) % this.capacity] ?? 0;
    return out;
  }
}

/**
 * Streaming box-filter resampler to mono at a lower (or any) rate. The browser mic runs at the
 * hardware rate (44.1/48 kHz); the engine wants 16 kHz. Averaging each output bin keeps the
 * speech band clean without a filter design, and works chunk by chunk with no gaps.
 */
export class StreamResampler {
  private readonly ratio: number;
  private binLeft: number;
  private sum = 0;

  constructor(inputRate: number, outputRate: number) {
    if (!(inputRate > 0 && outputRate > 0 && Number.isFinite(inputRate + outputRate)))
      throw new RangeError("StreamResampler: rates must be positive and finite");
    this.ratio = inputRate / outputRate;
    this.binLeft = this.ratio;
  }

  /** Output samples completed by `input` (the unfinished bin waits for the next chunk). */
  push(input: Float32Array): Float32Array {
    const out = new Float32Array(Math.ceil(input.length / this.ratio) + 1);
    let written = 0;
    for (const sample of input) {
      let remaining = 1;
      while (remaining > 1e-9) {
        const take = Math.min(remaining, this.binLeft);
        this.sum += sample * take;
        this.binLeft -= take;
        remaining -= take;
        if (this.binLeft <= 1e-9) {
          out[written++] = this.sum / this.ratio;
          this.sum = 0;
          this.binLeft = this.ratio;
        }
      }
    }
    return out.slice(0, written);
  }
}

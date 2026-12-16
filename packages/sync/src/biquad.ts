/** Second-order IIR filter (RBJ audio-EQ cookbook), direct form I. Stateful: one per stream. */
export class Biquad {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  private constructor(
    private readonly b0: number,
    private readonly b1: number,
    private readonly b2: number,
    private readonly a1: number,
    private readonly a2: number,
  ) {}

  static lowPass(sampleRate: number, cutoffHz: number, q = Math.SQRT1_2): Biquad {
    const { cos, alpha } = Biquad.angles(sampleRate, cutoffHz, q);
    const a0 = 1 + alpha;
    const b = (1 - cos) / 2 / a0;
    return new Biquad(b, 2 * b, b, (-2 * cos) / a0, (1 - alpha) / a0);
  }

  static highPass(sampleRate: number, cutoffHz: number, q = Math.SQRT1_2): Biquad {
    const { cos, alpha } = Biquad.angles(sampleRate, cutoffHz, q);
    const a0 = 1 + alpha;
    const b = (1 + cos) / 2 / a0;
    return new Biquad(b, -2 * b, b, (-2 * cos) / a0, (1 - alpha) / a0);
  }

  /** Constant 0 dB peak gain band-pass (used for formants in the synthetic test signal). */
  static bandPass(sampleRate: number, centreHz: number, q: number): Biquad {
    const { cos, alpha } = Biquad.angles(sampleRate, centreHz, q);
    const a0 = 1 + alpha;
    return new Biquad(alpha / a0, 0, -alpha / a0, (-2 * cos) / a0, (1 - alpha) / a0);
  }

  private static angles(sampleRate: number, hz: number, q: number) {
    const w = (2 * Math.PI * Math.min(hz, sampleRate * 0.45)) / sampleRate;
    return { cos: Math.cos(w), alpha: Math.sin(w) / (2 * q) };
  }

  process(x: number): number {
    const y =
      this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

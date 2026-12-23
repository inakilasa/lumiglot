/**
 * After the first real windows: does transcription keep up with the film? (ADR-0008)
 * The median of window time ÷ audio length over at least MIN_WINDOWS windows, so one slow window
 * (a page in the background, a long first load) never decides.
 */
export const MIN_WINDOWS = 8;
/** Measured median above this: the model cannot keep up on this device. */
export const TOO_SLOW_RATIO = 1;

export interface SpeedVerdict {
  readonly median: number;
  readonly windows: number;
  readonly tooSlow: boolean;
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

/** Accumulates windows of one model; `verdict` is undefined until enough windows ran. */
export class SpeedCheck {
  private readonly ratios: number[] = [];

  add(ms: number, audioMs: number): void {
    if (!(audioMs > 0) || !(ms >= 0)) return;
    this.ratios.push(ms / audioMs);
    if (this.ratios.length > 40) this.ratios.shift();
  }

  verdict(): SpeedVerdict | undefined {
    if (this.ratios.length < MIN_WINDOWS) return undefined;
    const value = Math.round(median(this.ratios) * 100) / 100;
    return { median: value, windows: this.ratios.length, tooSlow: value > TOO_SLOW_RATIO };
  }
}

/**
 * One SpeedCheck per model for the page. A model judged too slow is announced once
 * (`newlySlow`), never again on this page until `forget` (the user chose or retried it).
 */
export class SpeedJudge<Model> {
  private readonly checks = new Map<Model, SpeedCheck>();
  private readonly judged = new Set<Model>();

  add(model: Model, ms: number, audioMs: number): { verdict?: SpeedVerdict; newlySlow: boolean } {
    const check = this.checks.get(model) ?? new SpeedCheck();
    this.checks.set(model, check);
    check.add(ms, audioMs);
    const verdict = check.verdict();
    if (!verdict) return { newlySlow: false };
    const newlySlow = verdict.tooSlow && !this.judged.has(model);
    if (newlySlow) this.judged.add(model);
    return { verdict, newlySlow };
  }

  forget(model: Model): void {
    this.judged.delete(model);
    this.checks.delete(model);
  }
}

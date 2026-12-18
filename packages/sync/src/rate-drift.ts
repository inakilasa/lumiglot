/**
 * Playback rate drift (M5-T4d): subtitles timed for 23.976 fps on a 25 fps copy run ~4.3 %
 * fast (~1.3 s per 30 s re-check), so the offsets of successive re-checks grow on a line. Each
 * re-check gives one observation: where the film was at the middle of its window. Once 3+
 * observations from disjoint windows line up with a slope off the clock's rate, the clock takes
 * that rate. A seek or a chance peak breaks the line (a step, not a slope), so it is not a rate.
 */
import type { Verification } from "./verify";

export interface RatePoint {
  /** Heard time at the middle of a re-check window. */
  heardMs: number;
  /** Film time the re-check put there. */
  mediaMs: number;
  /** From a confirmed re-check (not a mismatch). */
  confirmed?: boolean;
}

export interface RateOptions {
  /** Slopes farther than this from 1 are not a frame-rate mismatch (25 / 23.976 is 4.3 %). */
  maxDeviation: number;
  /**
   * A new rate must differ this much from the clock's: smaller drifts (23.976 vs 24 fps, 0.1 %)
   * stay with the dead-band corrections, and a 3-point fit on a steady film wanders by ~0.2 %.
   */
  minChange: number;
  /** Every observation within this of the fitted line (envelope precision p90 ~250 ms). */
  maxResidualMs: number;
  /** Heard time the observations must span. */
  minSpanMs: number;
  /** Observations a fit needs (and the most it uses: the latest). */
  minPoints: number;
  maxPoints: number;
}

export const DEFAULT_RATE_OPTIONS: RateOptions = {
  maxDeviation: 0.05,
  minChange: 0.01,
  maxResidualMs: 400,
  minSpanMs: 50_000,
  minPoints: 3,
  maxPoints: 4,
};

export interface RateFit {
  rate: number;
  /** At least one fitted observation came from a confirmed re-check (not only mismatches). */
  confirmed: boolean;
  /** Film time on the fitted line at heard time `heardMs`. */
  mediaAt(heardMs: number): number;
}

/**
 * The rate of the latest observations (the last `maxPoints`, else the last `minPoints`: a seek
 * before them is left out), or undefined when they do not line up or match `currentRate`. Every
 * step between two observations must drift the same way as the fit, by at least half of it:
 * a single step (seek) with flat stretches around it is no rate even when its residuals are small.
 */
export function fitRate(
  points: readonly RatePoint[],
  currentRate: number,
  o: RateOptions = DEFAULT_RATE_OPTIONS,
): RateFit | undefined {
  for (const count of [o.maxPoints, o.minPoints]) {
    if (points.length < count) continue;
    const fit = lineUp(points.slice(-count), currentRate, o);
    if (fit) return fit;
  }
  return undefined;
}

function lineUp(points: readonly RatePoint[], currentRate: number, o: RateOptions) {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || last.heardMs - first.heardMs < o.minSpanMs) return undefined;
  const line = leastSquares(points);
  const change = line.rate - currentRate;
  if (Math.abs(line.rate - 1) > o.maxDeviation || Math.abs(change) < o.minChange) return undefined;
  for (let i = 0; i < points.length; i++) {
    const p = points[i] as RatePoint;
    if (Math.abs(p.mediaMs - line.mediaAt(p.heardMs)) > o.maxResidualMs) return undefined;
    const previous = points[i - 1];
    if (!previous) continue;
    const step = (p.mediaMs - previous.mediaMs) / (p.heardMs - previous.heardMs) - currentRate;
    if (step * Math.sign(change) < Math.abs(change) / 2) return undefined;
  }
  return { ...line, confirmed: points.some((p) => p.confirmed === true) };
}

function leastSquares(points: readonly RatePoint[]): Omit<RateFit, "confirmed"> {
  const n = points.length;
  const meanHeard = points.reduce((s, p) => s + p.heardMs, 0) / n;
  const meanMedia = points.reduce((s, p) => s + p.mediaMs, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const p of points) {
    sxy += (p.heardMs - meanHeard) * (p.mediaMs - meanMedia);
    sxx += (p.heardMs - meanHeard) ** 2;
  }
  const rate = sxx > 0 ? sxy / sxx : 1;
  return { rate, mediaAt: (heardMs) => meanMedia + rate * (heardMs - meanHeard) };
}

/**
 * Re-checks this sure (local margin) give an observation, mismatches included: a drifting clock
 * leaves the ±1.5 s band within a minute, and 3 observations must still line up.
 */
export const RATE_MIN_MARGIN = 0.1;

/** The latest observations of the follow loop, and their fit. */
export class RateTracker {
  private points: RatePoint[] = [];

  constructor(private readonly o: RateOptions = DEFAULT_RATE_OPTIONS) {}

  /**
   * Where a sure re-check put the film at the middle of its window: `lockStartMs` is the window
   * start on the clock, `spanMs` the window in film time, `heardMidMs` its middle in heard time.
   */
  observe(v: Verification, lockStartMs: number, spanMs: number, heardMidMs: number): void {
    if (v.kind === "unsure" || v.margin < RATE_MIN_MARGIN) return;
    const confirmed = v.kind === "confirmed";
    const startMs = confirmed ? lockStartMs + v.offsetMs : v.mediaStartMs;
    this.points.push({ heardMs: heardMidMs, mediaMs: startMs + spanMs / 2, confirmed });
    if (this.points.length > this.o.maxPoints) this.points.shift();
  }

  fit(currentRate: number): RateFit | undefined {
    return fitRate(this.points, currentRate, this.o);
  }

  /**
   * The film stopped: older observations are on another line. A relocation does not reset (it
   * may be drift caught up); `fitRate`'s step rule keeps a seek out of a fit instead.
   */
  reset(): void {
    this.points = [];
  }
}

/**
 * Speech activity heard at `rate` (film ms per heard ms) resampled onto the film's timeline, so
 * a re-check compares it with the cues frame for frame (a 30 s window at 4.3 % is 1.3 s longer
 * in film time). Linear interpolation; the input itself when `rate` is 1.
 */
export function stretchActivity(activity: Float32Array, rate: number): Float32Array {
  if (rate === 1 || activity.length === 0) return activity;
  const out = new Float32Array(Math.max(1, Math.round(activity.length * rate)));
  const lastIndex = activity.length - 1;
  for (let j = 0; j < out.length; j++) {
    const at = Math.min(j / rate, lastIndex);
    const i = Math.floor(at);
    const a = activity[i] ?? 0;
    const b = activity[Math.min(i + 1, lastIndex)] ?? a;
    out[j] = a + (b - a) * (at - i);
  }
  return out;
}

import { CLOCK_DRIFT_PPM, CLOCK_SAMPLES } from "./limits.js";

/** One ping/pong: t0 sent (local), t1 received (peer), t2 answered (peer), t3 back (local). */
export interface ClockSample {
  t0: number;
  t1: number;
  t2: number;
  t3: number;
}

export interface OffsetEstimate {
  /** peerClock − localClock, in ms. */
  offsetMs: number;
  /** Half the round trip of the best sample plus assumed drift since: the true offset is inside ±this. */
  uncertaintyMs: number;
  samples: number;
}

/**
 * NTP-style offset between two devices' clocks, through the relay. The sample with the
 * smallest round trip wins (least queueing, least asymmetry); its half round trip bounds the
 * error. Samples age out and the bound grows with assumed crystal drift.
 */
export class ClockOffset {
  #samples: Array<ClockSample & { rtt: number }> = [];

  add(sample: ClockSample): void {
    const rtt = sample.t3 - sample.t0 - (sample.t2 - sample.t1);
    const sane =
      [sample.t0, sample.t1, sample.t2, sample.t3].every(Number.isFinite) &&
      sample.t3 >= sample.t0 &&
      sample.t2 >= sample.t1 &&
      rtt >= 0;
    if (!sane) return;
    this.#samples.push({ ...sample, rtt });
    if (this.#samples.length > CLOCK_SAMPLES) this.#samples.shift();
  }

  /** After a suspension or reconnection the local clock may have paused or jumped: start over. */
  reset(): void {
    this.#samples = [];
  }

  estimate(localNow: number): OffsetEstimate | null {
    let best: (ClockSample & { rtt: number }) | undefined;
    let bestBound = Number.POSITIVE_INFINITY;
    for (const sample of this.#samples) {
      const bound = sample.rtt / 2 + driftSince(sample.t3, localNow);
      if (bound < bestBound) {
        best = sample;
        bestBound = bound;
      }
    }
    if (!best) return null;
    const offsetMs = (best.t1 - best.t0 + (best.t2 - best.t3)) / 2;
    return { offsetMs, uncertaintyMs: bestBound, samples: this.#samples.length };
  }
}

function driftSince(at: number, now: number): number {
  return (Math.max(0, now - at) * CLOCK_DRIFT_PPM) / 1e6;
}

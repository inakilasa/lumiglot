import { Biquad } from "./biquad";

export interface VadOptions {
  /** Analysis frame (and output step). */
  frameMs: number;
  /** Speech band kept before measuring energy (cuts hum, rumble and hiss). */
  lowHz: number;
  highHz: number;
  /** Noise floor = minimum frame energy over this trailing window ("minimum statistics"). */
  floorWindowMs: number;
  /** dB above the floor mapped to probability 0 and 1 (linear ramp in between). */
  silenceDb: number;
  speechDb: number;
}

/** Smoothing radius (frames of 20 ms) used before `alignEnvelope`: bridges pauses < ~200 ms. */
export const DEFAULT_SMOOTH_RADIUS = 5;

export const DEFAULT_VAD_OPTIONS: VadOptions = {
  frameMs: 20,
  lowHz: 250,
  highHz: 3500,
  floorWindowMs: 1500,
  silenceDb: 4,
  speechDb: 12,
};

/** Frame energies below this are treated as digital silence (avoids log(0)). */
const MIN_ENERGY_DB = -100;

/**
 * Streaming energy VAD: band-pass → frame energy (dB) → distance to a trailing minimum
 * (adapts to room noise and TV volume changes) → speech probability 0..1 per frame.
 * Causal and allocation-light, so it can run on every mic chunk. Needs a quieter frame
 * (a pause) within `floorWindowMs` to see speech: the first frames of a stream read as 0.
 */
export class SpeechDetector {
  private readonly options: VadOptions;
  private readonly frameSamples: number;
  private readonly highPass: Biquad;
  private readonly lowPass: Biquad;
  private readonly history: Float64Array;
  private historyCount = 0;
  private sum = 0;
  private filled = 0;

  constructor(sampleRate: number, options: Partial<VadOptions> = {}) {
    this.options = { ...DEFAULT_VAD_OPTIONS, ...options };
    const { frameMs, floorWindowMs } = this.options;
    if (!(frameMs >= 5 && frameMs <= 100 && floorWindowMs > 0 && floorWindowMs <= 10_000))
      throw new RangeError("VAD: frameMs must be 5..100 and floorWindowMs 1..10000");
    this.frameSamples = Math.max(1, Math.round((sampleRate * this.options.frameMs) / 1000));
    this.highPass = Biquad.highPass(sampleRate, this.options.lowHz);
    this.lowPass = Biquad.lowPass(sampleRate, this.options.highHz);
    const floorFrames = Math.ceil(this.options.floorWindowMs / this.options.frameMs);
    this.history = new Float64Array(Math.max(1, floorFrames));
  }

  /** Samples of the frame in progress: heard, but not yet part of any returned frame. */
  get pendingSamples(): number {
    return this.filled;
  }

  /** Feeds mono samples; returns the probabilities of the frames completed by this chunk. */
  push(samples: Float32Array): Float32Array {
    const out: number[] = [];
    for (const sample of samples) {
      const filtered = this.lowPass.process(this.highPass.process(sample));
      this.sum += filtered * filtered;
      this.filled++;
      if (this.filled === this.frameSamples) {
        out.push(this.frameProbability(this.sum / this.frameSamples));
        this.sum = 0;
        this.filled = 0;
      }
    }
    return Float32Array.from(out);
  }

  private frameProbability(meanSquare: number): number {
    const db = meanSquare > 0 ? 10 * Math.log10(meanSquare) : MIN_ENERGY_DB;
    // Digital silence (muted mic, codec DTX) is not room noise: keep it out of the floor,
    // otherwise any faint noise after it would read as speech.
    if (db <= MIN_ENERGY_DB) return 0;
    this.history[this.historyCount % this.history.length] = db;
    this.historyCount++;
    const aboveFloor = db - this.floor();
    const { silenceDb, speechDb } = this.options;
    return Math.min(1, Math.max(0, (aboveFloor - silenceDb) / (speechDb - silenceDb)));
  }

  private floor(): number {
    const count = Math.min(this.historyCount, this.history.length);
    let min = Number.POSITIVE_INFINITY;
    for (let i = 0; i < count; i++) min = Math.min(min, this.history[i] ?? min);
    return min;
  }
}

/** Batch helper: speech probability per `frameMs` frame for a whole buffer. */
export function detectSpeech(
  samples: Float32Array,
  sampleRate: number,
  options: Partial<VadOptions> = {},
): Float32Array {
  return new SpeechDetector(sampleRate, options).push(samples);
}

/**
 * Bridges short pauses between syllables and words so speech looks like a subtitle cue:
 * a symmetric (non-causal) max filter of `radius` frames followed by a mean filter.
 */
export function smoothActivity(values: Float32Array, radius = DEFAULT_SMOOTH_RADIUS): Float32Array {
  if (!(radius >= 0 && radius <= 50)) throw new RangeError("smoothActivity: radius must be 0..50");
  return meanFilter(maxFilter(values, radius), radius);
}

function maxFilter(values: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let max = 0;
    const end = Math.min(values.length - 1, i + radius);
    for (let j = Math.max(0, i - radius); j <= end; j++) max = Math.max(max, values[j] ?? 0);
    out[i] = max;
  }
  return out;
}

function meanFilter(values: Float32Array, radius: number): Float32Array {
  const prefix = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i++) prefix[i + 1] = (prefix[i] ?? 0) + (values[i] ?? 0);
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const from = Math.max(0, i - radius);
    const to = Math.min(values.length, i + radius + 1);
    out[i] = ((prefix[to] ?? 0) - (prefix[from] ?? 0)) / (to - from);
  }
  return out;
}

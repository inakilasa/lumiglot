import { ENGINE_SAMPLE_RATE } from "./engine-types";

/**
 * The input of the Citrinet speech models (ADR-0022): log-mel features as NVIDIA NeMo computes
 * them (pre-emphasis, 25 ms Hann windows every 10 ms, 80 Slaney mel bands, each band normalised
 * over the window). The models were trained on exactly this, so the numbers are not tunable.
 */
export const MEL_BANDS = 80;
const HOP = 160;
const WINDOW = 400;
const FFT = 512;
const BINS = FFT / 2 + 1;
const PRE_EMPHASIS = 0.97;
const LOG_GUARD = 2 ** -24;
const STD_GUARD = 1e-5;

export interface LogMel {
  /** `MEL_BANDS` rows of `frames` values, band after band. */
  readonly data: Float32Array;
  readonly frames: number;
}

/** Slaney's mel scale: linear up to 1 kHz, logarithmic above. */
const LOG_STEP = Math.log(6.4) / 27;
const toMel = (hz: number) => (hz < 1000 ? (hz * 3) / 200 : 15 + Math.log(hz / 1000) / LOG_STEP);
const toHz = (mel: number) => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp(LOG_STEP * (mel - 15)));

/** Area-normalised triangular filters, `MEL_BANDS` rows of `BINS` weights. */
function melFilters(): Float64Array {
  const top = toMel(ENGINE_SAMPLE_RATE / 2);
  const edge = (i: number) => toHz((top * i) / (MEL_BANDS + 1));
  const filters = new Float64Array(MEL_BANDS * BINS);
  for (let band = 0; band < MEL_BANDS; band++) {
    const [low, mid, high] = [edge(band), edge(band + 1), edge(band + 2)];
    for (let bin = 0; bin < BINS; bin++) {
      const hz = (bin * ENGINE_SAMPLE_RATE) / FFT;
      const weight = Math.min((hz - low) / (mid - low), (high - hz) / (high - mid));
      if (weight > 0) filters[band * BINS + bin] = (weight * 2) / (high - low);
    }
  }
  return filters;
}

function hann(): Float64Array {
  const window = new Float64Array(FFT); // the 400-sample window centred in the FFT frame
  const offset = (FFT - WINDOW) / 2;
  for (let i = 0; i < WINDOW; i++) {
    window[offset + i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1));
  }
  return window;
}

let tables: { filters: Float64Array; window: Float64Array } | undefined;

/** In-place radix-2 FFT of `FFT` complex values. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j] as number, re[i] as number]; // the imaginary part is zero
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const cos = Math.cos((2 * Math.PI * k) / size);
      const sin = -Math.sin((2 * Math.PI * k) / size);
      for (let a = k; a < n; a += size) butterfly(re, im, a, a + half, cos, sin);
    }
  }
}

function butterfly(
  re: Float64Array,
  im: Float64Array,
  a: number,
  b: number,
  cos: number,
  sin: number,
): void {
  const [ar, ai, br, bi] = [re[a] ?? 0, im[a] ?? 0, re[b] ?? 0, im[b] ?? 0];
  const tr = br * cos - bi * sin;
  const ti = br * sin + bi * cos;
  re[b] = ar - tr;
  im[b] = ai - ti;
  re[a] = ar + tr;
  im[a] = ai + ti;
}

/** Each band to mean 0 and (sample) standard deviation 1 over the window. */
function normalise(data: Float32Array, frames: number): void {
  for (let band = 0; band < MEL_BANDS; band++) {
    const row = data.subarray(band * frames, (band + 1) * frames);
    const mean = row.reduce((sum, v) => sum + v, 0) / frames;
    const variance = row.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, frames - 1);
    const scale = 1 / (Math.sqrt(variance) + STD_GUARD);
    for (let i = 0; i < frames; i++) row[i] = ((row[i] ?? 0) - mean) * scale;
  }
}

/** Log-mel features of 16 kHz mono audio: one frame per 10 ms. */
export function logMel(pcm: Float32Array): LogMel {
  tables ??= { filters: melFilters(), window: hann() };
  const { filters, window } = tables;
  const frames = Math.floor(pcm.length / HOP);
  const data = new Float32Array(MEL_BANDS * frames);
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let t = 0; t < frames; t++) {
    const start = t * HOP - FFT / 2; // centred on the hop; silence outside the window
    for (let i = 0; i < FFT; i++) {
      const at = start + i;
      re[i] =
        ((pcm[at] ?? 0) - PRE_EMPHASIS * (at < pcm.length ? (pcm[at - 1] ?? 0) : 0)) *
        (window[i] ?? 0);
    }
    im.fill(0);
    fft(re, im);
    const power = re.subarray(0, BINS).map((r, i) => r * r + (im[i] ?? 0) ** 2);
    for (let band = 0; band < MEL_BANDS; band++) {
      let energy = 0;
      for (let bin = 0; bin < BINS; bin++)
        energy += (power[bin] ?? 0) * (filters[band * BINS + bin] ?? 0);
      data[band * frames + t] = Math.log(energy + LOG_GUARD);
    }
  }
  normalise(data, frames);
  return { data, frames };
}

// Plain audio helpers for a practice recording: it stays in memory, at 16 kHz (the speech
// model's rate), and is never stored or sent.

/** Hard limit of one practice recording (iPhone memory; a film line is shorter). */
export const RECORD_LIMIT_MS = 15_000;

/** Samples allowed at `rate` within the limit. */
export const limitSamples = (rate: number) => Math.floor((rate * RECORD_LIMIT_MS) / 1000);

/** One buffer from the chunks, cut at `max` samples. */
export function joinChunks(chunks: readonly Float32Array[], max: number): Float32Array {
  const length = Math.min(
    max,
    chunks.reduce((sum, chunk) => sum + chunk.length, 0),
  );
  const out = new Float32Array(length);
  let at = 0;
  for (const chunk of chunks) {
    if (at >= length) break;
    const part = chunk.subarray(0, length - at);
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * Linear resampling for playback (the output device's rate, e.g. 48 kHz on an iPhone). Good
 * enough for listening to one's own voice; the speech model gets the 16 kHz original.
 */
export function resampleLinear(
  pcm: Float32Array,
  from: number,
  to: number,
): Float32Array<ArrayBuffer> {
  if (from === to || pcm.length === 0) return new Float32Array(pcm);
  const length = Math.max(1, Math.round((pcm.length * to) / from));
  const out = new Float32Array(length);
  const step = from / to;
  const last = pcm.length - 1;
  for (let i = 0; i < length; i += 1) {
    const pos = Math.min(i * step, last);
    const left = Math.floor(pos);
    const right = Math.min(left + 1, last);
    const frac = pos - left;
    out[i] = (pcm[left] ?? 0) * (1 - frac) + (pcm[right] ?? 0) * frac;
  }
  return out;
}

/** Milliseconds of audio in `samples` at `rate`. */
export const durationMs = (samples: number, rate: number) => Math.round((samples * 1000) / rate);

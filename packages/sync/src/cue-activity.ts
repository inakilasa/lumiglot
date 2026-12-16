import type { Cue } from "@lumiglot/core";

/**
 * Expected speech envelope from subtitles: 1 for frames covered by a cue, 0 elsewhere.
 * Frame `i` covers media time `[fromMs + i*frameMs, fromMs + (i+1)*frameMs)`.
 */
export function cueActivity(
  cues: readonly Cue[],
  fromMs: number,
  toMs: number,
  frameMs: number,
): Float32Array {
  const frames = Math.max(0, Math.ceil((toMs - fromMs) / frameMs));
  const out = new Float32Array(frames);
  for (const cue of cues) {
    if (cue.endMs <= fromMs || cue.startMs >= toMs) continue;
    const first = Math.max(0, Math.floor((cue.startMs - fromMs) / frameMs));
    const last = Math.min(frames, Math.ceil((cue.endMs - fromMs) / frameMs));
    out.fill(1, first, last);
  }
  return out;
}

/** Averages groups of `factor` frames (last partial group included). */
export function downsample(values: Float32Array, factor: number): Float32Array {
  if (factor <= 1) return values;
  const out = new Float32Array(Math.ceil(values.length / factor));
  for (let i = 0; i < out.length; i++) {
    const start = i * factor;
    const end = Math.min(values.length, start + factor);
    let sum = 0;
    for (let j = start; j < end; j++) sum += values[j] ?? 0;
    out[i] = sum / (end - start);
  }
  return out;
}

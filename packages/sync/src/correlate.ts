/**
 * Pearson correlation between `pattern` and every window of `track` starting at lags
 * `0..track.length - pattern.length`. Windows with no variance (all speech or all silence)
 * score 0: they carry no timing information, and so do lags outside the track (`lagFrom` may
 * be negative). O(lags × pattern) — fine for a coarse pass.
 */
export function correlateAtLags(
  pattern: Float32Array,
  track: Float32Array,
  lagFrom = 0,
  lagTo = track.length - pattern.length,
): Float32Array {
  const n = pattern.length;
  const lags = Math.max(0, lagTo - lagFrom + 1);
  const out = new Float32Array(lags);
  const centred = centre(pattern);
  const patternNorm = Math.sqrt(centred.reduce((sum, v) => sum + v * v, 0));
  if (n === 0 || patternNorm === 0) return out;
  const { sums, squares } = prefixSums(track);
  for (let k = 0; k < lags; k++) {
    const lag = lagFrom + k;
    if (lag < 0 || lag + n > track.length) continue;
    const sum = (sums[lag + n] ?? 0) - (sums[lag] ?? 0);
    const sumSq = (squares[lag + n] ?? 0) - (squares[lag] ?? 0);
    const trackNorm = Math.sqrt(Math.max(0, sumSq - (sum * sum) / n));
    if (trackNorm < 1e-9) continue;
    let dot = 0;
    for (let i = 0; i < n; i++) dot += (centred[i] ?? 0) * (track[lag + i] ?? 0);
    out[k] = dot / (patternNorm * trackNorm);
  }
  return out;
}

function centre(values: Float32Array): Float64Array {
  let mean = 0;
  for (const v of values) mean += v;
  mean /= values.length || 1;
  return Float64Array.from(values, (v) => v - mean);
}

function prefixSums(values: Float32Array) {
  const sums = new Float64Array(values.length + 1);
  const squares = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i++) {
    const v = values[i] ?? 0;
    sums[i + 1] = (sums[i] ?? 0) + v;
    squares[i + 1] = (squares[i] ?? 0) + v * v;
  }
  return { sums, squares };
}

/** Index of the highest score, and the highest score farther than `exclusion` from it. */
export function bestPeak(scores: Float32Array, exclusion: number) {
  let best = -1;
  for (let i = 0; i < scores.length; i++)
    if (best < 0 || (scores[i] ?? 0) > (scores[best] ?? 0)) best = i;
  let runnerUp = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < scores.length; i++)
    if (Math.abs(i - best) > exclusion) runnerUp = Math.max(runnerUp, scores[i] ?? 0);
  return {
    index: best,
    score: scores[best] ?? 0,
    runnerUp: Number.isFinite(runnerUp) ? runnerUp : 0,
  };
}

/**
 * Up to `count` local maxima (score > 0, > the left neighbour, ≥ the right one: a flat top
 * counts once, at its first index), best first, each more than `distance` lags from every
 * better one (greedy non-maximum suppression). Shoulders of a peak are not local maxima, so
 * they never come back as fake rivals. `first`, when given, is kept first (the caller's best).
 */
export function topPeaks(
  scores: Float32Array,
  count: number,
  distance: number,
  first?: number,
): number[] {
  const at = (i: number) => scores[i] ?? Number.NEGATIVE_INFINITY;
  const maxima: number[] = [];
  for (let i = 0; i < scores.length; i++)
    if (at(i) > 0 && at(i) > at(i - 1) && at(i) >= at(i + 1)) maxima.push(i);
  maxima.sort((a, b) => at(b) - at(a) || a - b);
  const kept: number[] = first === undefined || count < 1 ? [] : [first];
  for (const i of maxima) {
    if (kept.length >= count) break;
    if (kept.every((k) => Math.abs(k - i) > distance)) kept.push(i);
  }
  return kept;
}

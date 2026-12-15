import type { Cue } from "@lumiglot/core";

/** Upper bound on compared start pairs (sampled cues × neighbours), whatever the track density. */
const MAX_DIFFS = 100_000;

export interface OffsetOptions {
  /** Largest offset considered between the two tracks. */
  maxOffsetMs: number;
  /** Histogram resolution. */
  binMs: number;
  /** Primary cues sampled (evenly) to keep long tracks cheap. */
  sampleSize: number;
}

const DEFAULTS: OffsetOptions = { maxOffsetMs: 30_000, binMs: 250, sampleSize: 300 };

/** First index whose start is >= `timeMs` (cues sorted by start). */
function lowerBound(cues: readonly Cue[], timeMs: number): number {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if ((cues[mid]?.startMs ?? Number.POSITIVE_INFINITY) < timeMs) low = mid + 1;
    else high = mid;
  }
  return low;
}

function sample<T>(items: readonly T[], size: number): T[] {
  if (items.length <= size) return [...items];
  const step = items.length / size;
  return Array.from({ length: size }, (_, i) => items[Math.floor(i * step)] as T);
}

/** Every `primary.start - secondary.start` within ±maxOffsetMs, for sampled primary cues. */
function startDifferences(primary: readonly Cue[], secondary: readonly Cue[], o: OffsetOptions) {
  const diffs: number[] = [];
  for (const a of sample(primary, o.sampleSize)) {
    for (let j = lowerBound(secondary, a.startMs - o.maxOffsetMs); j < secondary.length; j++) {
      const b = secondary[j];
      if (!b || b.startMs > a.startMs + o.maxOffsetMs || diffs.length >= MAX_DIFFS) break;
      diffs.push(a.startMs - b.startMs);
    }
  }
  return diffs;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/**
 * Offset to add to `secondary` times so they line up with `primary` (e.g. two releases of the
 * same film). Mode of a smoothed histogram of start-time differences, refined with a median.
 * Ties prefer the smaller offset. Returns 0 when nothing can be compared.
 */
export function estimateOffset(
  primary: readonly Cue[],
  secondary: readonly Cue[],
  options: Partial<OffsetOptions> = {},
): number {
  const o = { ...DEFAULTS, ...options };
  const diffs = startDifferences(primary, secondary, o);
  if (diffs.length === 0) return 0;
  const bins = new Map<number, number>();
  for (const d of diffs)
    bins.set(Math.round(d / o.binMs), (bins.get(Math.round(d / o.binMs)) ?? 0) + 1);
  const score = (bin: number) =>
    (bins.get(bin - 1) ?? 0) + 2 * (bins.get(bin) ?? 0) + (bins.get(bin + 1) ?? 0);
  let best = 0;
  for (const bin of bins.keys()) {
    const better =
      score(bin) > score(best) || (score(bin) === score(best) && Math.abs(bin) < Math.abs(best));
    if (better) best = bin;
  }
  const near = diffs.filter((d) => Math.abs(d / o.binMs - best) <= 1);
  return Math.round(median(near)) + 0; // `+ 0` turns -0 into 0
}

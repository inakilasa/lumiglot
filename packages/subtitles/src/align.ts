import type { Cue } from "@lumiglot/core";
import { estimateOffset } from "./align-offset";

/** A group of primary cues shown together with a group of secondary cues (either may be empty). */
export interface AlignedPair {
  primary: Cue[];
  secondary: Cue[];
  /** Time overlap (IoU, 0–1) of the two groups after offset correction; 0 for unmatched cues. */
  confidence: number;
}

export interface Alignment {
  /** Offset added to secondary times before matching. */
  offsetMs: number;
  pairs: AlignedPair[];
}

export interface AlignOptions {
  /** Known offset for the secondary track; estimated when omitted. */
  offsetMs?: number;
  /** Max time distance between cues that may still be matched. */
  windowMs?: number;
}

/** Allowed groupings [primary, secondary]: 1-1, splits/merges up to 3, and unmatched cues. */
const BEADS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 0],
  [0, 1],
  [1, 2],
  [2, 1],
  [1, 3],
  [3, 1],
];
/** Cost of leaving a cue unmatched: a match only wins when IoU > 1 - 2 × SKIP_COST (0.2). */
const SKIP_COST = 0.4;
/** Extra cost per cue beyond 1-1, so equal-quality 1-1 matches are preferred over groups. */
const GROUP_PENALTY = 0.05;
const DEFAULT_WINDOW_MS = 10_000;
/**
 * Max states per row. Time alone does not bound the band (hostile files can give thousands of
 * cues the same timestamp), so rows are also clamped around the diagonal: total work stays
 * O((n + 1) × MAX_BAND + m) whatever the timings.
 */
const MAX_BAND = 300;

interface Span {
  startMs: number;
  endMs: number;
}

function spanOf(cues: readonly Cue[], from: number, count: number, shiftMs: number): Span {
  let startMs = Number.POSITIVE_INFINITY;
  let endMs = Number.NEGATIVE_INFINITY;
  for (let index = from; index < from + count; index++) {
    const cue = cues[index];
    if (!cue) continue;
    startMs = Math.min(startMs, cue.startMs + shiftMs);
    endMs = Math.max(endMs, cue.endMs + shiftMs);
  }
  return { startMs, endMs };
}

function intersectionOverUnion(a: Span, b: Span): number {
  const overlap = Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);
  const union = Math.max(a.endMs, b.endMs) - Math.min(a.startMs, b.startMs);
  return overlap > 0 && union > 0 ? overlap / union : 0;
}

interface Grid {
  /** Row i allows states (i, j) for lo[i] <= j <= hi[i]: next unmatched cues are A[i] and B[j]. */
  lo: Int32Array;
  hi: Int32Array;
  cost: Float64Array[];
  bead: Int8Array[];
}

/** Band of states worth exploring: B cues more than `windowMs` away from A[i] are not matched. */
function buildGrid(a: readonly Cue[], b: readonly Cue[], shiftMs: number, windowMs: number): Grid {
  const n = a.length;
  const m = b.length;
  const lo = new Int32Array(n + 1);
  const hi = new Int32Array(n + 1);
  let low = 0;
  let high = 0;
  for (let i = 0; i < n; i++) {
    const t = a[i]?.startMs ?? 0;
    while (low < m && (b[low]?.startMs ?? 0) + shiftMs < t - windowMs) low++;
    while (high < m && (b[high]?.startMs ?? 0) + shiftMs <= t + windowMs) high++;
    // Clamp around the diagonal; max/min of monotone sequences keep lo and hi non-decreasing.
    const diagonal = Math.min(Math.max(Math.round((i * m) / n), low), Math.max(high, low));
    lo[i] = i === 0 ? 0 : Math.max(low, diagonal - MAX_BAND / 2);
    hi[i] = Math.max(Math.min(high, diagonal + MAX_BAND / 2), lo[i] ?? 0);
  }
  lo[n] = n > 0 ? (lo[n - 1] ?? 0) : 0; // after the last primary cue, trailing ones can be skipped
  hi[n] = m;
  lo[0] = 0; // the walk always starts at (0, 0), also when the primary track is empty
  // Each row must reach the next one by skipping secondary cues that fall between them.
  for (let i = n - 1; i >= 0; i--) hi[i] = Math.max(hi[i] ?? 0, lo[i + 1] ?? 0);
  const width = (i: number) => (hi[i] ?? 0) - (lo[i] ?? 0) + 1;
  const cost = Array.from({ length: n + 1 }, (_, i) =>
    new Float64Array(width(i)).fill(Number.POSITIVE_INFINITY),
  );
  const bead = Array.from({ length: n + 1 }, (_, i) => new Int8Array(width(i)).fill(-1));
  return { lo, hi, cost, bead };
}

function beadCost(
  a: readonly Cue[],
  b: readonly Cue[],
  i: number,
  j: number,
  k: number,
  l: number,
  shiftMs: number,
) {
  if (k === 0 || l === 0) return { cost: SKIP_COST * (k + l), iou: 0 };
  const iou = intersectionOverUnion(spanOf(a, i, k, 0), spanOf(b, j, l, shiftMs));
  return { cost: 1 - iou + GROUP_PENALTY * (k + l - 2), iou };
}

/** Monotone minimum-cost alignment (Gale–Church style) over the band, filled forwards. */
function fillGrid(grid: Grid, a: readonly Cue[], b: readonly Cue[], shiftMs: number): void {
  const { lo, hi, cost, bead } = grid;
  (cost[0] as Float64Array)[0] = 0;
  for (let i = 0; i <= a.length; i++) {
    for (let j = lo[i] ?? 0; j <= (hi[i] ?? 0); j++) {
      const here = cost[i]?.[j - (lo[i] ?? 0)] ?? Number.POSITIVE_INFINITY;
      if (here === Number.POSITIVE_INFINITY) continue;
      BEADS.forEach(([k, l], index) => {
        const ni = i + k;
        const nj = j + l;
        if (ni > a.length || nj > b.length || nj < (lo[ni] ?? 0) || nj > (hi[ni] ?? 0)) return;
        const next = here + beadCost(a, b, i, j, k, l, shiftMs).cost;
        const cell = nj - (lo[ni] ?? 0);
        if (next < (cost[ni]?.[cell] ?? Number.POSITIVE_INFINITY)) {
          (cost[ni] as Float64Array)[cell] = next;
          (bead[ni] as Int8Array)[cell] = index;
        }
      });
    }
  }
}

function backtrack(
  grid: Grid,
  a: readonly Cue[],
  b: readonly Cue[],
  shiftMs: number,
): AlignedPair[] {
  const pairs: AlignedPair[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    const [k, l] = BEADS[grid.bead[i]?.[j - (grid.lo[i] ?? 0)] ?? -1] ?? [0, 0];
    if (k === 0 && l === 0) throw new Error("Alignment backtrack failed"); // unreachable by design
    i -= k;
    j -= l;
    const { iou } = beadCost(a, b, i, j, k, l, shiftMs);
    pairs.push({
      primary: a.slice(i, i + k),
      secondary: b.slice(j, j + l),
      confidence: Math.round(iou * 100) / 100,
    });
  }
  return pairs.reverse();
}

/** Unmatched cues can be emitted in either order with equal cost: show them chronologically. */
function chronological(pairs: AlignedPair[], shiftMs: number): AlignedPair[] {
  const start = (p: AlignedPair) =>
    Math.min(
      p.primary[0]?.startMs ?? Number.POSITIVE_INFINITY,
      (p.secondary[0]?.startMs ?? Number.POSITIVE_INFINITY) + shiftMs,
    );
  return pairs
    .map((pair, index) => ({ pair, index, start: start(pair) }))
    .sort((x, y) => x.start - y.start || x.index - y.index)
    .map(({ pair }) => pair);
}

/**
 * Pair the cues of two tracks of the same video (e.g. English + Spanish) by time overlap.
 * Handles a global offset between releases, cues split or merged differently (up to 1:3 / 3:1)
 * and cues present in only one track. Both inputs must be sorted by start (as parsed).
 * Linear in track length: only cues within `windowMs` (and a bounded band) are compared.
 */
export function alignTracks(
  primary: readonly Cue[],
  secondary: readonly Cue[],
  options: AlignOptions = {},
): Alignment {
  const offsetMs = options.offsetMs ?? estimateOffset(primary, secondary);
  const grid = buildGrid(primary, secondary, offsetMs, options.windowMs ?? DEFAULT_WINDOW_MS);
  fillGrid(grid, primary, secondary, offsetMs);
  return {
    offsetMs,
    pairs: chronological(backtrack(grid, primary, secondary, offsetMs), offsetMs),
  };
}

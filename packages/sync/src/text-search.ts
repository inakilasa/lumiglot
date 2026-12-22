import { lookupWord, type TextIndex } from "./text-index";

/** A word Whisper heard and about when: ms before the end of its window (estimated). */
export interface HeardWord {
  word: string;
  beforeEndMs: number;
}

/** One track word a heard word matched: `cue` is its index in the cue list. */
export interface TextMatch {
  word: string;
  cue: number;
}

/** A film position the words point to: film time at the end of the transcribed window. */
export interface TextCandidate {
  mediaEndMs: number;
  /** Evidence (bits) of the heard words found here in order, each different word once. */
  bits: number;
  matches: TextMatch[];
}

export interface TextSearchOptions {
  /** Window end positions considered (film ms). */
  searchFromMs: number;
  searchToMs: number;
  /** Candidates returned, best first. */
  count: number;
}

/** Search constants (M7b-T6 bench, ADR-0006). */
export const TEXT_SEARCH = {
  /** Vote resolution over film time. */
  binMs: 250,
  /** A heard word's estimated time is off by up to this, plus a share of the window. */
  toleranceMs: 1_500,
  toleranceShare: 0.25,
  /** Peaks rescored in order, at least this far apart. */
  peaks: 16,
  peakDistanceMs: 3_000,
  /** Track words around a peak compared in order: window plus this on both sides. */
  slackMs: 2_000,
  /** Words that prove less than this do not vote (they still count when rescoring). */
  minVoteBits: 0.5,
  /** Heard words used per window (untrusted ASR output: bounds the cost). */
  maxHeard: 64,
  /** A word matching more track words than this is too common to vote (cost bound). */
  maxPostings: 4_000,
  /** Votes (occurrence × heard word) per window, rarest words first (untrusted track: cost bound). */
  maxVotes: 64_000,
  /** Track words compared around a peak (real speech: ~50; an untrusted track may cram more). */
  maxSpanTokens: 600,
};

const MAX_BINS = (6 * 3_600_000) / TEXT_SEARCH.binMs + 1;

interface Resolved {
  heard: HeardWord[];
  ids: number[][];
}

function resolveHeard(index: TextIndex, heard: readonly HeardWord[]): Resolved {
  const kept = heard.slice(0, TEXT_SEARCH.maxHeard);
  return { heard: kept, ids: kept.map((h) => lookupWord(index, h.word)) };
}

/** Track word id → the heard words (indexes) that may be it. */
function heardById(r: Resolved): Map<number, number[]> {
  const byId = new Map<number, number[]>();
  r.ids.forEach((ids, i) => {
    for (const id of ids) byId.set(id, [...(byId.get(id) ?? []), i]);
  });
  return byId;
}

/**
 * Votes for window ends: each track word a heard word may be (itself or one typo away) adds
 * its bits once to every end its occurrences allow (occurrence time + how long before the end
 * it was heard ± tolerance). Rarest words vote first, within `maxVotes`.
 */
function vote(index: TextIndex, r: Resolved, windowMs: number, o: TextSearchOptions) {
  const { binMs } = TEXT_SEARCH;
  const tolerance = TEXT_SEARCH.toleranceMs + TEXT_SEARCH.toleranceShare * windowMs;
  const bins = Math.min(
    MAX_BINS,
    Math.max(1, Math.ceil((o.searchToMs - o.searchFromMs) / binMs) + 1),
  );
  const diff = new Float64Array(bins + 1);
  let budget = TEXT_SEARCH.maxVotes;
  const byBits = [...heardById(r)].sort(([a], [b]) => (index.bits[b] ?? 0) - (index.bits[a] ?? 0));
  for (const [id, heardAt] of byBits) {
    const bits = index.bits[id] ?? 0;
    const postings = index.postings[id];
    if (!postings || bits < TEXT_SEARCH.minVoteBits) continue;
    const cost = postings.length * heardAt.length;
    if (postings.length > TEXT_SEARCH.maxPostings || cost > budget) continue;
    budget -= cost;
    const ends: number[] = [];
    for (const k of postings)
      for (const i of heardAt) ends.push((index.timeOf[k] ?? 0) + (r.heard[i]?.beforeEndMs ?? 0));
    addSpans(diff, ends, tolerance, bits, o.searchFromMs, bins);
  }
  let run = 0;
  const votes = new Float64Array(bins);
  for (let b = 0; b < bins; b++) votes[b] = run += diff[b] ?? 0;
  return votes;
}

/** Adds `bits` over the union of [end ± tolerance] for every end (bin units). */
function addSpans(
  diff: Float64Array,
  ends: number[],
  tolerance: number,
  bits: number,
  fromMs: number,
  bins: number,
): void {
  const { binMs } = TEXT_SEARCH;
  ends.sort((a, b) => a - b);
  let open = -1;
  let close = -1;
  const flush = () => {
    if (open < close) {
      diff[open] = (diff[open] ?? 0) + bits;
      diff[close] = (diff[close] ?? 0) - bits;
    }
  };
  for (const end of ends) {
    const a = Math.max(0, Math.floor((end - tolerance - fromMs) / binMs));
    const b = Math.min(bins, Math.ceil((end + tolerance - fromMs) / binMs) + 1);
    if (a >= b) continue;
    if (a <= close) close = Math.max(close, b);
    else {
      flush();
      open = a;
      close = b;
    }
  }
  flush();
}

/** Highest vote bins, best first, at least `peakDistanceMs` apart. */
function peaksOf(votes: Float64Array, fromMs: number): number[] {
  const { binMs, peaks, peakDistanceMs } = TEXT_SEARCH;
  const order: number[] = [];
  for (let b = 0; b < votes.length; b++) if ((votes[b] ?? 0) > 0) order.push(b);
  order.sort((a, b) => (votes[b] ?? 0) - (votes[a] ?? 0));
  const picked: number[] = [];
  for (const b of order) {
    if (picked.length >= peaks) break;
    if (picked.every((p) => Math.abs(p - b) * binMs >= peakDistanceMs)) picked.push(b);
  }
  return picked.map((b) => fromMs + b * binMs);
}

/** First token at or after `ms` (tokens are in time order). */
function firstTokenAt(index: TextIndex, ms: number): number {
  let lo = 0;
  let hi = index.timeOf.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((index.timeOf[mid] ?? 0) < ms) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Heard words found in order among the track words around `endMs` (weighted LCS on bits),
 * each different track word counted once; the end is re-estimated from the matched words.
 */
function rescore(index: TextIndex, r: Resolved, windowMs: number, endMs: number): TextCandidate {
  const to = firstTokenAt(index, endMs + TEXT_SEARCH.slackMs);
  const from = Math.max(
    firstTokenAt(index, endMs - windowMs - TEXT_SEARCH.slackMs),
    to - TEXT_SEARCH.maxSpanTokens,
  );
  const pairs = lcsPairs(index, r, from, to);
  const counted = new Set<number>();
  let bits = 0;
  const matches: TextMatch[] = [];
  const ends: { end: number; bits: number }[] = [];
  for (const [i, k] of pairs) {
    const id = index.wordOf[k] ?? 0;
    const b = index.bits[id] ?? 0;
    ends.push({ end: (index.timeOf[k] ?? 0) + (r.heard[i]?.beforeEndMs ?? 0), bits: b + 0.01 });
    if (counted.has(id)) continue;
    counted.add(id);
    bits += b;
    matches.push({ word: index.vocab[id] ?? "", cue: index.cueOf[k] ?? 0 });
  }
  return { mediaEndMs: weightedMedian(ends) ?? endMs, bits, matches };
}

function weightedMedian(values: { end: number; bits: number }[]): number | undefined {
  const sorted = [...values].sort((a, b) => a.end - b.end);
  const half = sorted.reduce((s, v) => s + v.bits, 0) / 2;
  let run = 0;
  for (const v of sorted) {
    run += v.bits;
    if (run >= half) return v.end;
  }
  return undefined;
}

/** Weighted longest common subsequence: matched (heard index, token) pairs in order. */
function lcsPairs(index: TextIndex, r: Resolved, from: number, to: number): [number, number][] {
  const n = r.heard.length;
  const m = Math.max(0, to - from);
  const score = new Float64Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = 1; i <= n; i++) {
    const ids = r.ids[i - 1] ?? [];
    for (let j = 1; j <= m; j++) {
      const id = index.wordOf[from + j - 1] ?? -1;
      const diag = ids.includes(id)
        ? (score[at(i - 1, j - 1)] ?? 0) + (index.bits[id] ?? 0) + 0.01
        : 0;
      score[at(i, j)] = Math.max(diag, score[at(i - 1, j)] ?? 0, score[at(i, j - 1)] ?? 0);
    }
  }
  const pairs: [number, number][] = [];
  for (let i = n, j = m; i > 0 && j > 0; ) {
    const here = score[at(i, j)] ?? 0;
    if (here === (score[at(i - 1, j)] ?? 0)) i--;
    else if (here === (score[at(i, j - 1)] ?? 0)) j--;
    else {
      pairs.push([i - 1, from + j - 1]);
      i--;
      j--;
    }
  }
  return pairs.reverse();
}

/**
 * Where in the film these words were said (M7b-T6): votes over every position of the track,
 * then the best peaks rescored in order. Milliseconds for a 2 h track.
 */
export function searchText(
  index: TextIndex,
  heard: readonly HeardWord[],
  windowMs: number,
  options: TextSearchOptions,
): TextCandidate[] {
  if (!(windowMs > 0 && options.searchToMs >= options.searchFromMs)) return [];
  const r = resolveHeard(index, heard);
  if (r.ids.every((ids) => ids.length === 0)) return [];
  const votes = vote(index, r, windowMs, options);
  const found = peaksOf(votes, options.searchFromMs)
    .map((end) => rescore(index, r, windowMs, end))
    .filter((c) => c.bits > 0)
    .sort((a, b) => b.bits - a.bits);
  const unique: TextCandidate[] = [];
  for (const c of found)
    if (unique.every((u) => Math.abs(u.mediaEndMs - c.mediaEndMs) >= TEXT_SEARCH.peakDistanceMs))
      unique.push(c);
  return unique.slice(0, options.count);
}

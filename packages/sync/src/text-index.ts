import type { Cue } from "@lumiglot/core";
import { transcriptWords } from "./transcript-match";

/**
 * The whole subtitle track as one word stream (M7b-T6, ADR-0006): every cue word folded like
 * `transcriptWords`, with an estimated film time, the cue it came from and how much a match on
 * it proves. Built once per locate, linear in the track's words; lookups are a map read.
 */
export interface TextIndex {
  /** Per token: word id, estimated film time (ms) and cue index. */
  readonly wordOf: Int32Array;
  readonly timeOf: Float64Array;
  readonly cueOf: Int32Array;
  /** Per word id: the word, its token positions (ascending) and its weight in bits. */
  readonly vocab: readonly string[];
  readonly postings: readonly Int32Array[];
  readonly bits: Float64Array;
  /** Film time of the last token (ms). */
  readonly endMs: number;
  readonly ids: ReadonlyMap<string, number>;
  /** One-deletion variants of words ≥ `FUZZY_MIN_LENGTH` letters → word ids (one typo). */
  readonly variants: ReadonlyMap<string, readonly number[]>;
}

/** Tokens a search window holds about (8–12 s of dialogue plus slack): the chance unit. */
export const CHANCE_WINDOW_TOKENS = 32;
/** Weight cap: a word seen once proves much, but no single word should lock alone. */
export const MAX_WORD_BITS = 8;
/** One typo allowed from this length on (as `matchTranscript`: shorter words collide). */
export const FUZZY_MIN_LENGTH = 5;
/** Longer words match exactly only (ASR rarely makes them; they cost L² in variants). */
export const FUZZY_MAX_LENGTH = 20;
/**
 * Fuzzy keys per track (a real film: ~60k). Untrusted track: words past the budget match
 * exactly only; without it, 2 MB of distinct 40-letter words held ~360 MB (ADR-0006).
 */
export const MAX_VARIANT_KEYS = 300_000;
/** Track words one heard word may stand for (an untrusted track could hold many near-twins). */
const MAX_FUZZY_MATCHES = 8;
/** Untrusted track: words longer than this are cut (they never come out of ASR anyway). */
const MAX_WORD_CHARS = 40;
/**
 * Untrusted track: words after this many are not indexed. A dense 3 h film has ~30k; the
 * parser's limits still allow ~1.6M, which would cost ~250 MB here (ADR-0006).
 */
export const MAX_TRACK_TOKENS = 200_000;
/** Characters read per cue, before tokenizing (the parser keeps 1,000; real cues ~100). */
export const MAX_CUE_CHARS = 2_000;

/**
 * Evidence a match on a word gives that the window sits here and not at a random place:
 * −log2 of the chance that a random window of `CHANCE_WINDOW_TOKENS` holds the word. "the"
 * scores ~0, a word seen once in a film ~8 (capped).
 */
export function wordBits(occurrences: number, tokens: number): number {
  const chance = Math.min(1, (CHANCE_WINDOW_TOKENS * occurrences) / Math.max(1, tokens));
  return Math.min(MAX_WORD_BITS, Math.log2(1 / Math.max(chance, 2 ** -MAX_WORD_BITS)));
}

interface Draft {
  words: string[];
  times: number[];
  cues: number[];
}

/** Words of one cue spread over its duration by character position (speech is not uniform). */
function addCue(draft: Draft, cue: Cue, index: number): void {
  const budget = MAX_TRACK_TOKENS - draft.words.length;
  const words = transcriptWords(cue.text.slice(0, MAX_CUE_CHARS))
    .slice(0, budget)
    .map((w) => w.slice(0, MAX_WORD_CHARS));
  const chars = words.reduce((sum, w) => sum + w.length + 1, 0);
  const span = Math.max(0, cue.endMs - cue.startMs);
  let before = 0;
  for (const word of words) {
    const mid = before + (word.length + 1) / 2;
    draft.words.push(word);
    draft.times.push(cue.startMs + (span * mid) / Math.max(1, chars));
    draft.cues.push(index);
    before += word.length + 1;
  }
}

const fuzzy = (word: string) => word.length >= FUZZY_MIN_LENGTH && word.length <= FUZZY_MAX_LENGTH;

function deletions(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) out.push(word.slice(0, i) + word.slice(i + 1));
  return out;
}

function variantsOf(vocab: readonly string[]): Map<string, number[]> {
  const variants = new Map<string, number[]>();
  let keys = 0;
  vocab.forEach((word, id) => {
    if (!fuzzy(word) || keys + word.length + 1 > MAX_VARIANT_KEYS) return;
    keys += word.length + 1;
    for (const key of [word, ...deletions(word)]) {
      const list = variants.get(key);
      if (!list) variants.set(key, [id]);
      else if (list.at(-1) !== id) list.push(id);
    }
  });
  return variants;
}

/** All cue words, sorted by film time (cues may overlap). */
function timeOrdered(cues: readonly Cue[]): Draft {
  const raw: Draft = { words: [], times: [], cues: [] };
  for (const [i, cue] of cues.entries()) {
    if (raw.words.length >= MAX_TRACK_TOKENS) break;
    addCue(raw, cue, i);
  }
  const order = raw.times
    .map((_, k) => k)
    .sort((a, b) => (raw.times[a] ?? 0) - (raw.times[b] ?? 0));
  return {
    words: order.map((k) => raw.words[k] ?? ""),
    times: order.map((k) => raw.times[k] ?? 0),
    cues: order.map((k) => raw.cues[k] ?? 0),
  };
}

/** Indexes `cues`; `cueOf` keeps each word's index in `cues`. */
export function buildTextIndex(cues: readonly Cue[]): TextIndex {
  const draft = timeOrdered(cues);
  const ids = new Map<string, number>();
  const vocab: string[] = [];
  const wordOf = new Int32Array(draft.words.length);
  const counts: number[] = [];
  draft.words.forEach((word, k) => {
    let id = ids.get(word);
    if (id === undefined) {
      id = vocab.length;
      ids.set(word, id);
      vocab.push(word);
      counts.push(0);
    }
    wordOf[k] = id;
    counts[id] = (counts[id] ?? 0) + 1;
  });
  const timeOf = Float64Array.from(draft.times);
  const postings = postingsOf(wordOf, counts);
  const bits = Float64Array.from(counts, (n) => wordBits(n, wordOf.length));
  const endMs = draft.times.reduce((end, t) => Math.max(end, t), 0);
  return {
    wordOf,
    timeOf,
    cueOf: Int32Array.from(draft.cues),
    vocab,
    postings,
    bits,
    endMs,
    ids,
    variants: variantsOf(vocab),
  };
}

/** Token positions per word, ascending (tokens are in film-time order). */
function postingsOf(wordOf: Int32Array, counts: number[]): Int32Array[] {
  const postings = counts.map((n) => new Int32Array(n));
  const filled = new Int32Array(counts.length);
  wordOf.forEach((id, k) => {
    const list = postings[id] as Int32Array;
    list[filled[id] ?? 0] = k;
    filled[id] = (filled[id] ?? 0) + 1;
  });
  return postings;
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** Track words a heard word may be: itself, or one typo away when both are ≥ 5 letters. */
export function lookupWord(index: TextIndex, heard: string): number[] {
  const exact = index.ids.get(heard);
  if (!fuzzy(heard)) return exact === undefined ? [] : [exact];
  const found = new Set<number>(exact === undefined ? [] : [exact]);
  for (const key of [heard, ...deletions(heard)])
    for (const id of index.variants.get(key) ?? []) {
      const word = index.vocab[id] ?? "";
      if (fuzzy(word) && withinOneEdit(heard, word)) found.add(id);
    }
  return [...found].slice(0, MAX_FUZZY_MATCHES);
}

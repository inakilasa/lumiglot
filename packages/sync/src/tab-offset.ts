import type { Cue } from "@lumiglot/core";
import { type EnvelopeCandidates, envelopeCandidates } from "./align";
import { alignWindowMs, DEFAULT_LOCK_POLICY, decideLock, nextCheckpointMs } from "./lock-policy";
import { smoothActivity } from "./vad";

/**
 * Offset search for a subtitle FILE against a video whose clock we can read (the browser
 * extension, M8-T4): the film position is known, only the file's timing is not. The speech
 * activity heard from the tab, laid out on the video's own clock (`ActivityRun`), is aligned with
 * the file's cues at a few frame-rate ratios; the best one must pass the usual lock gate
 * (ADR-0003 `decideLock`), so a weak match never moves the subtitles.
 *
 * The answer is a linear map from file time to video time: `video = file × scale + offsetMs`.
 */
export interface TabOffsetOptions {
  /** How far the file may be off at the listening point, both ways (ms). */
  searchRadiusMs: number;
  /**
   * File-to-video time ratios tried in one window, the one in use first. A window tells 1 from a
   * 4 % PAL change only roughly and cannot tell close ratios apart (ADR-0013): the ratio for the
   * rest of the film comes from two locks far apart (`fitTwoLocks`).
   */
  scales: readonly number[];
  /** Another ratio must beat the first one's score by this much. */
  scaleEdge: number;
  /** Frame step of the activity (the VAD `frameMs`). */
  frameMs: number;
  /**
   * Lock gate. The PWA's margin-only gate leans on a speech model to settle doubtful peaks; the
   * extension has none, and with it a file of another film or another part locked every time in
   * the simulation (ADR-0013). So a lock needs this margin over the best rival at every
   * checkpoint, and this envelope score (tuned on the synthetic film: 60/60 true files locked
   * within 0.21 s, 0/120 wrong files locked).
   */
  lockMargin: number;
  minScore: number;
}

export const DEFAULT_TAB_OFFSET_OPTIONS: TabOffsetOptions = {
  searchRadiusMs: 10 * 60_000,
  scales: [1, 25 / 23.976, 23.976 / 25],
  scaleEdge: 0.05,
  frameMs: 20,
  lockMargin: 0.25,
  minScore: 0.8,
};

export interface TabOffsetMap {
  scale: number;
  offsetMs: number;
}

export type TabOffsetDecision =
  | { kind: "lock"; map: TabOffsetMap; score: number; margin: number }
  | { kind: "listen"; nextCheckMs: number };

/** What one checkpoint saw: kept by the caller so the next one can tell a persistent peak. */
export interface TabOffsetPeak {
  scale: number;
  offsetMs: number;
}

interface ScaleResult {
  scale: number;
  found: EnvelopeCandidates;
  offsetMs: number;
  score: number;
}

const scaled = (cues: readonly Cue[], scale: number): Cue[] =>
  scale === 1
    ? [...cues]
    : cues.map((c) => ({
        ...c,
        startMs: Math.round(c.startMs * scale),
        endMs: Math.round(c.endMs * scale),
      }));

function alignAtScale(
  window: Float32Array,
  windowStartMs: number,
  cues: readonly Cue[],
  scale: number,
  o: TabOffsetOptions,
): ScaleResult | undefined {
  // The window may start before the file's first moment (listening from the video's start with an
  // early file): only a window that misses the file entirely is out of range.
  const earliestMs = -window.length * o.frameMs;
  const found = envelopeCandidates(window, scaled(cues, scale), {
    frameMs: o.frameMs,
    searchFromMs: Math.max(earliestMs, windowStartMs - o.searchRadiusMs),
    searchToMs: Math.max(earliestMs, windowStartMs + o.searchRadiusMs),
    count: DEFAULT_LOCK_POLICY.maxCandidates,
    distanceMs: DEFAULT_LOCK_POLICY.candidateDistanceMs,
  });
  const best = found?.candidates[0];
  if (!found || !best) return undefined;
  return { scale, found, offsetMs: windowStartMs - best.mediaStartMs, score: best.score };
}

function best(results: ScaleResult[], first: number, edge: number): ScaleResult | undefined {
  const inUse = results.find((r) => r.scale === first);
  let top = inUse;
  for (const r of results) {
    const bar = (top?.score ?? Number.NEGATIVE_INFINITY) + (top === inUse ? edge : 0);
    if (r !== inUse && r.score > bar) top = r;
  }
  return top;
}

/** Same peak as the previous checkpoint: same ratio, offset within this much. */
const PERSIST_MS = 300;

export interface TabOffsetSearch {
  decision: TabOffsetDecision;
  /** The best peak of this checkpoint (pass it back as `previous` next time). */
  peak: TabOffsetPeak | undefined;
}

/**
 * One checkpoint. `run` is the activity heard so far on the video clock (raw VAD values,
 * `frameMs` apart, first frame at `run.startMs` of video time; `heardMs`: all heard in this run,
 * when the activity keeps only its newest part); `cues` are the file's own times.
 * Uses the trailing lock-policy window, so a silent opening slides out.
 */
export function searchTabOffset(
  run: { startMs: number; activity: Float32Array; heardMs?: number },
  cues: readonly Cue[],
  previous: TabOffsetPeak | undefined,
  options: Partial<TabOffsetOptions> = {},
): TabOffsetSearch {
  const o = { ...DEFAULT_TAB_OFFSET_OPTIONS, ...options };
  // All heard in this run (the activity may keep only its newest part): checkpoints go on from it.
  const keptMs = run.activity.length * o.frameMs;
  const heardMs = Math.max(keptMs, run.heardMs ?? keptMs);
  const frames = Math.floor(alignWindowMs(keptMs) / o.frameMs);
  const window = smoothActivity(run.activity.subarray(run.activity.length - frames));
  const windowStartMs = run.startMs + (run.activity.length - frames) * o.frameMs;
  const results: ScaleResult[] = [];
  for (const scale of o.scales) {
    const r = alignAtScale(window, windowStartMs, cues, scale, o);
    if (r) results.push(r);
  }
  const top = best(results, o.scales[0] ?? 1, o.scaleEdge);
  const peak = top && { scale: top.scale, offsetMs: top.offsetMs };
  const persisted =
    !!top &&
    !!previous &&
    previous.scale === top.scale &&
    Math.abs(previous.offsetMs - top.offsetMs) <= PERSIST_MS;
  const gate = { minMargin: o.lockMargin, strongMargin: o.lockMargin };
  const lock = decideLock(heardMs, top?.found, gate, undefined, persisted);
  // No speech model in the extension: an ambiguous or weak window just keeps listening.
  if (lock.kind !== "lock" || !top || lock.score < o.minScore)
    return { decision: { kind: "listen", nextCheckMs: nextCheckpointMs(heardMs) }, peak };
  return {
    decision: {
      kind: "lock",
      map: { scale: top.scale, offsetMs: Math.round(top.offsetMs) },
      score: lock.score,
      margin: lock.margin,
    },
    peak,
  };
}

/** A lock: this video time showed this file time. */
export interface TabLockPoint {
  videoMs: number;
  fileMs: number;
}

/** Common frame-rate ratios between releases (file → video), and 1. */
export const KNOWN_SCALES: readonly number[] = [
  1,
  25 / 23.976,
  23.976 / 25,
  25 / 24,
  24 / 25,
  24 / 23.976,
  23.976 / 24,
];

/** Two locks closer than this cannot measure a ratio (100 ms error over 5 min = 0.03 %). */
export const TWO_LOCKS_MIN_APART_MS = 5 * 60_000;
const SNAP = 0.0015;

/**
 * The ratio between two locks far apart, snapped to a known frame-rate ratio. Undefined when
 * they are too close or the ratio is not a known one (then trust only the newest lock).
 */
export function fitTwoLocks(older: TabLockPoint, newer: TabLockPoint): TabOffsetMap | undefined {
  const fileSpan = newer.fileMs - older.fileMs;
  if (!(Math.abs(fileSpan) >= TWO_LOCKS_MIN_APART_MS)) return undefined;
  const ratio = (newer.videoMs - older.videoMs) / fileSpan;
  const scale = KNOWN_SCALES.find((s) => Math.abs(ratio / s - 1) <= SNAP);
  if (scale === undefined) return undefined;
  return { scale, offsetMs: Math.round(newer.videoMs - newer.fileMs * scale) };
}

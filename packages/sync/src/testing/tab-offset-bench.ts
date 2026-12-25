import type { Cue } from "@lumiglot/core";
import { ActivityRun } from "../activity-run";
import { nextCheckpointMs } from "../lock-policy";
import { searchTabOffset, type TabOffsetMap, type TabOffsetPeak } from "../tab-offset";
import { detectSpeech } from "../vad";
import {
  CLIP_RATE,
  CLIPS,
  type ClipSpec,
  FILM_DURATION_MS,
  renderClip,
  syntheticFilm,
} from "./clips";
import { planFilm } from "./film";

/** One simulated M8-T4 run: a file off by `truth` heard at video position `positionMs`. */
export interface TabOffsetTrial {
  profile: string;
  positionMs: number;
  truth: TabOffsetMap;
  /** Error at the position heard (ms), undefined = no lock (the old offset stays). */
  errorMs: number | undefined;
  wrongScale: boolean;
  /** Error 10 minutes of film later with the map found (shows a wrong ratio). */
  laterErrorMs: number | undefined;
  lockedAtMs: number | undefined;
  /** Search time per checkpoint (ms, this machine). */
  searchMs: number[];
}

/** File cues for a film whose video times are `cue`: video = file × scale + offset. */
export function fileCues(cues: readonly Cue[], truth: TabOffsetMap): Cue[] {
  const toFile = (ms: number) => Math.round((ms - truth.offsetMs) / truth.scale);
  return cues
    .map((c) => ({ ...c, startMs: toFile(c.startMs), endMs: toFile(c.endMs) }))
    .filter((c) => c.endMs > 0);
}

/** The extension's listening limit (apps/extension listen-session.ts). */
const LISTEN_LIMIT_MS = 150_000;
const film = syntheticFilm();
/** Another film (other seed): its file must never lock on our film's sound. */
const otherFilm = planFilm(777, FILM_DURATION_MS);

interface FirstLock {
  map: TabOffsetMap;
  heard: number;
}

/** Listens like the extension: checkpoints of the lock policy, stops at the first lock. */
function firstLock(
  frames: Float32Array,
  positionMs: number,
  cues: readonly Cue[],
  searchMs: number[],
) {
  const run = new ActivityRun();
  let previous: TabOffsetPeak | undefined;
  let next = nextCheckpointMs(0);
  for (let i = 0; i < frames.length; i++) {
    run.push(positionMs + i * 20, frames[i] ?? 0);
    const heard = (i + 1) * 20;
    if (heard < next) continue;
    const started = performance.now();
    const { decision, peak } = searchTabOffset(
      { startMs: run.startMs, activity: run.activity(), heardMs: heard },
      cues,
      previous,
    );
    searchMs.push(performance.now() - started);
    previous = peak;
    if (decision.kind === "lock") return { map: decision.map, heard } satisfies FirstLock;
    next = decision.nextCheckMs;
  }
  return undefined;
}

const heardAt = (spec: ClipSpec, positionMs: number) =>
  detectSpeech(
    renderClip(film, { ...spec, mediaStartMs: positionMs, durationMs: LISTEN_LIMIT_MS }),
    CLIP_RATE,
  );

/** One simulated M8-T4 run: a file off by `truth` heard at video position `positionMs`. */
export function tabOffsetTrial(
  spec: ClipSpec,
  positionMs: number,
  truth: TabOffsetMap,
): TabOffsetTrial {
  const searchMs: number[] = [];
  const lock = firstLock(
    heardAt(spec, positionMs),
    positionMs,
    fileCues(film.cues, truth),
    searchMs,
  );
  const base = { profile: spec.id, positionMs, truth, searchMs };
  if (!lock)
    return {
      ...base,
      errorMs: undefined,
      laterErrorMs: undefined,
      wrongScale: false,
      lockedAtMs: undefined,
    };
  const error = (at: number) =>
    Math.round(
      ((at - truth.offsetMs) / truth.scale - (at - lock.map.offsetMs) / lock.map.scale) *
        lock.map.scale,
    );
  const at = positionMs + lock.heard;
  return {
    ...base,
    errorMs: error(at),
    laterErrorMs: error(at + 600_000),
    wrongScale: Math.abs(lock.map.scale - truth.scale) > 1e-6,
    lockedAtMs: lock.heard,
  };
}

/**
 * The wrong file for what is heard at `positionMs`: another film's whole file, and a short file of
 * another part of this film (the video starting at 0). true = it locked (must never happen).
 */
export function wrongFileLocks(spec: ClipSpec, positionMs: number) {
  const frames = heardAt(spec, positionMs);
  const from = (positionMs + 1_800_000) % 6_000_000;
  const part = film.cues
    .filter((c) => c.startMs >= from && c.endMs <= from + LISTEN_LIMIT_MS)
    .map((c) => ({ ...c, startMs: c.startMs - from, endMs: c.endMs - from }));
  return {
    otherFilm: firstLock(frames, positionMs, otherFilm.cues, []) !== undefined,
    otherPart: firstLock(frames, 0, part, []) !== undefined,
  };
}

export const TAB_OFFSET_TRUTHS: readonly TabOffsetMap[] = [
  { scale: 1, offsetMs: 2_400 },
  { scale: 1, offsetMs: -41_700 },
  { scale: 25 / 23.976, offsetMs: 1_000 },
  { scale: 23.976 / 25, offsetMs: -3_000 },
];

export function tabOffsetGrid(perTruth: number): Array<[ClipSpec, number, TabOffsetMap]> {
  const out: Array<[ClipSpec, number, TabOffsetMap]> = [];
  for (const spec of CLIPS)
    for (const truth of TAB_OFFSET_TRUTHS)
      for (let k = 0; k < perTruth; k++)
        out.push([spec, 300_000 + ((k * 1_771_377 + spec.mediaStartMs) % 6_000_000), truth]);
  return out;
}

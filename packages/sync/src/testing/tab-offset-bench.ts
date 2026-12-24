import type { Cue } from "@lumiglot/core";
import { ActivityRun } from "../activity-run";
import { nextCheckpointMs } from "../lock-policy";
import { searchTabOffset, type TabOffsetMap, type TabOffsetPeak } from "../tab-offset";
import { detectSpeech } from "../vad";
import { CLIP_RATE, CLIPS, type ClipSpec, renderClip, syntheticFilm } from "./clips";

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

const LISTEN_LIMIT_MS = 90_000;
const film = syntheticFilm();

/** Listens like the extension: checkpoints of the lock policy, stops at the first lock. */
export function tabOffsetTrial(
  spec: ClipSpec,
  positionMs: number,
  truth: TabOffsetMap,
): TabOffsetTrial {
  const clip = renderClip(film, { ...spec, mediaStartMs: positionMs, durationMs: LISTEN_LIMIT_MS });
  const frames = detectSpeech(clip, CLIP_RATE);
  const cues = fileCues(film.cues, truth);
  const run = new ActivityRun();
  const searchMs: number[] = [];
  let previous: TabOffsetPeak | undefined;
  let next = nextCheckpointMs(0);
  for (let i = 0; i < frames.length; i++) {
    run.push(positionMs + i * 20, frames[i] ?? 0);
    const heard = (i + 1) * 20;
    if (heard < next) continue;
    const started = performance.now();
    const { decision, peak } = searchTabOffset(
      { startMs: run.startMs, activity: run.activity() },
      cues,
      previous,
    );
    searchMs.push(performance.now() - started);
    previous = peak;
    if (decision.kind === "lock") {
      const at = positionMs + heard;
      const found = (at - decision.map.offsetMs) / decision.map.scale;
      const real = (at - truth.offsetMs) / truth.scale;
      const later = at + 600_000;
      const laterFound = (later - decision.map.offsetMs) / decision.map.scale;
      const laterReal = (later - truth.offsetMs) / truth.scale;
      return {
        laterErrorMs: Math.round((laterReal - laterFound) * decision.map.scale),
        profile: spec.id,
        positionMs,
        truth,
        errorMs: Math.round((real - found) * decision.map.scale),
        wrongScale: Math.abs(decision.map.scale - truth.scale) > 1e-6,
        lockedAtMs: heard,
        searchMs,
      };
    }
    next = decision.nextCheckMs;
  }
  return {
    profile: spec.id,
    positionMs,
    truth,
    errorMs: undefined,
    laterErrorMs: undefined,
    wrongScale: false,
    lockedAtMs: undefined,
    searchMs,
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

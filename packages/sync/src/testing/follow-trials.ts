import type { FollowEnd, FollowEvent, FollowOptions } from "../follow-types";
import { SyncEngine } from "../sync-engine";
import { CLIP_RATE, type ClipSpec, renderClip } from "./clips";
import { film } from "./engine-trials";
import {
  type Answer,
  FakeClock,
  type FakeTranscriber,
  fakeAudioSource,
  fakeTranscriber,
} from "./fakes";
import type { FilmPlan } from "./film";
import type { FilmWords } from "./follow-asr-fakes";
import { createRng } from "./rng";
import { roomNoise } from "./room";
import { WORSE_SLACK_MS } from "./verify-bench";

// Shared trials for the SyncEngine.follow tests (M5-T4b): what the mic hears while the film
// plays, pauses and plays on, with a fake clock that runs in step with the audio.

/**
 * `play`: the film from `fromMs` for `ms` of heard audio, at `rate` film ms per heard ms (1 by
 * default; 25 / 23.976 when subtitles timed for 23.976 fps play on a 25 fps copy); `pause`: the
 * TV is silent (room noise only).
 */
export type Segment = { play: number; ms: number; rate?: number } | { pause: true; ms: number };

/** 25 fps copy, subtitles timed for 23.976 fps (PAL speed-up): the film runs ~4.3 % fast. */
export const PAL_SPEEDUP = 25 / 23.976;

/** The film as heard at `rate` from `fromMs`: speech spans moved onto the heard timeline. */
function stretchedFilm(fromMs: number, rate: number): FilmPlan {
  if (rate === 1) return film;
  const heard = (mediaMs: number) => fromMs + (mediaMs - fromMs) / rate;
  const speech = film.speech.map((s) => ({
    ...s,
    startMs: heard(s.startMs),
    endMs: heard(s.endMs),
  }));
  return { cues: film.cues, speech };
}

/** Mic audio of a sequence of segments (each `play` rendered on its own: a seam every segment). */
export function renderTimeline(clip: ClipSpec, segments: readonly Segment[]): Float32Array {
  const parts = segments.map((s, i) => {
    if ("play" in s)
      return renderClip(stretchedFilm(s.play, s.rate ?? 1), {
        ...clip,
        mediaStartMs: s.play,
        durationMs: s.ms,
      });
    const length = Math.round((s.ms * CLIP_RATE) / 1000);
    return roomNoise(createRng(1_000 + i), CLIP_RATE, length, clip.noiseDb);
  });
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Film time really playing at the end of the timeline (a pause keeps the last play's end). */
export function timelineEndMs(segments: readonly Segment[]): number {
  let end = 0;
  for (const s of segments) if ("play" in s) end = s.play + s.ms * (s.rate ?? 1);
  return end;
}

export interface FollowTrial {
  end: FollowEnd;
  /** The fake transcriber, when the trial had one. */
  transcriber?: FakeTranscriber;
  events: FollowEvent[];
  /** Clock error at the end: film time claimed − film time really playing. */
  errorMs: number;
}

/**
 * Follows a timeline from a lock `lockErrorMs` off the truth (the lock is taken at wall time 0,
 * when the first segment starts playing). With `words`, a fake transcriber hears those words of
 * the film (language "en").
 */
export async function followTimeline(
  clip: ClipSpec,
  segments: readonly Segment[],
  lockErrorMs: number,
  options: Partial<FollowOptions> = {},
  words?: FilmWords,
): Promise<FollowTrial> {
  const first = segments[0];
  if (!first || !("play" in first)) throw new Error("a timeline starts playing");
  const clock = new FakeClock();
  const pcm = renderTimeline(clip, segments);
  const audio = fakeAudioSource(pcm, { clock });
  const transcriber = words && fakeTranscriber(pcm, 0, timelineAnswer(segments, words));
  const events: FollowEvent[] = [];
  const engine = new SyncEngine({ audio, clock: clock.now, ...(transcriber && { transcriber }) });
  const session = engine.follow(film.cues, {
    lock: { mediaTimeMs: first.play + lockErrorMs, atMs: 0 },
    onEvent: (e) => events.push(e),
    ...(transcriber && { language: "en" }),
    ...options,
  });
  const end = await session.done;
  const errorMs = end.mediaTimeMs - timelineEndMs(segments);
  return { end, events, errorMs, ...(transcriber && { transcriber }) };
}

/** Film time really playing when `heardMs` of the timeline had been heard. */
export function truthAt(segments: readonly Segment[], heardMs: number): number {
  let at = 0;
  let media = 0;
  for (const s of segments) {
    const into = Math.min(s.ms, Math.max(0, heardMs - at));
    if ("play" in s) media = s.play + into * (s.rate ?? 1);
    at += s.ms;
    if (heardMs <= at) break;
  }
  return media;
}

/**
 * Corrections and relocations that left the clock farther from the truth (by more than
 * `WORSE_SLACK_MS`); with `only`, those it accepts.
 */
export function worseCorrections(
  trial: FollowTrial,
  segments: readonly Segment[],
  only?: (e: FollowEvent) => boolean,
): number {
  return trial.events.filter((e) => {
    if (e.kind !== "corrected" && e.kind !== "relocated" && e.kind !== "rate") return false;
    if (only && !only(e)) return false;
    const truth = truthAt(segments, e.heardMs);
    const before = Math.abs(e.mediaTimeMs - e.offsetMs - truth);
    return Math.abs(e.mediaTimeMs - truth) > before + WORSE_SLACK_MS;
  }).length;
}

/**
 * Unpauses (M5-T4e) that left the clock farther from the truth than the resume guess. Never
 * farther than no follow loop: the clock goes back to what it showed before the pause, run on.
 */
export function worseUnpauses(trial: FollowTrial, segments: readonly Segment[]): number {
  return trial.events.filter((e) => {
    if (e.kind !== "unpaused") return false;
    const truth = truthAt(segments, e.heardMs);
    const before = Math.abs(e.mediaTimeMs - e.offsetMs - truth);
    return Math.abs(e.mediaTimeMs - truth) > before + WORSE_SLACK_MS;
  }).length;
}

/** Pause points near `count` spread positions: in the middle of a line and between two lines. */
export function pausePoints(count: number): { midLine: number[]; gap: number[] } {
  const midLine: number[] = [];
  const gap: number[] = [];
  for (let k = 0; k < count; k++) {
    const base = 300_000 + k * 371_377;
    const i = film.cues.findIndex((c) => c.startMs > base);
    const cue = film.cues[i];
    const previous = film.cues[i - 1];
    if (!cue || !previous) continue;
    midLine.push(Math.round((cue.startMs + cue.endMs) / 2));
    gap.push(Math.round((previous.endMs + cue.startMs) / 2));
  }
  return { midLine, gap };
}

/** 70 s playing from `fromMs`, then a seek by `jumpMs` and 100 s playing on. */
export const seekTimeline = (fromMs: number, jumpMs: number): Segment[] => [
  { play: fromMs, ms: 70_000 },
  { play: fromMs + 70_000 + jumpMs, ms: 100_000 },
];

/** 50 s playing, a `pauseMs` pause, then 80 s playing on from the pause point. */
export const pauseTimeline = (atMs: number, pauseMs = 30_000): Segment[] => [
  { play: atMs - 50_000, ms: 50_000 },
  { pause: true, ms: pauseMs },
  { play: atMs, ms: 80_000 },
];

/**
 * 250 s of the film from `fromMs` at `rate` (subtitle ms per heard ms); with `pauseMs`, a pause
 * after 100 s (the film resumes where it stopped, at the same rate).
 */
export function driftTimeline(fromMs: number, rate: number, pauseMs = 0): Segment[] {
  if (pauseMs === 0) return [{ play: fromMs, ms: 250_000, rate }];
  return [
    { play: fromMs, ms: 100_000, rate },
    { pause: true, ms: pauseMs },
    { play: fromMs + 100_000 * rate, ms: 150_000, rate },
  ];
}

/**
 * An `Answer` for `fakeTranscriber(audio, 0, …)` over a timeline: the heard window is mapped
 * through each `play` segment to film time; pauses add nothing.
 */
export function timelineAnswer(segments: readonly Segment[], words: FilmWords): Answer {
  return (window) => {
    if (!window) return "";
    const parts: string[] = [];
    let at = 0;
    for (const s of segments) {
      const from = Math.max(at, window.fromMs);
      const to = Math.min(at + s.ms, window.toMs);
      if ("play" in s && to > from) {
        const rate = s.rate ?? 1;
        parts.push(words(s.play + (from - at) * rate, s.play + (to - at) * rate));
      }
      at += s.ms;
    }
    return parts.filter((p) => p.length > 0).join(" ");
  };
}

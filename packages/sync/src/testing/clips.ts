import { type FilmPlan, planFilm, zipfLines } from "./film";
import { createRng } from "./rng";
import { effects, levelChanges, musicBed, reverb, roomNoise, setLevel } from "./room";
import { renderSpeech } from "./speech";

/** Sample rate of the spike clips (what the mic pipeline resamples to). */
export const CLIP_RATE = 16_000;
export const FILM_SEED = 20_261_216;
export const FILM_DURATION_MS = 120 * 60_000;

export interface ClipSpec {
  id: string;
  /** Media time (ms) where the recording starts: the answer the aligner must find. */
  mediaStartMs: number;
  durationMs: number;
  conditions: string;
  speechDb: number;
  noiseDb: number;
  musicDb?: number;
  effectsDb?: number;
  levelRangeDb: number;
}

/** The 3 spike clips: quiet room, noisy room with volume changes, music under dialogue. */
export const CLIPS: readonly ClipSpec[] = [
  {
    id: "01-quiet-room",
    mediaStartMs: 120_000,
    durationMs: 30_000,
    conditions: "quiet room, speech 30 dB above room noise, steady volume",
    speechDb: -22,
    noiseDb: -52,
    levelRangeDb: 0,
  },
  {
    id: "02-noisy-room",
    mediaStartMs: 390_500,
    durationMs: 45_000,
    conditions: "fan noise (SNR ~8 dB), sound effects, TV volume steps ±8 dB",
    speechDb: -24,
    noiseDb: -32,
    effectsDb: -30,
    levelRangeDb: 8,
  },
  {
    id: "03-music-bed",
    mediaStartMs: 661_250,
    durationMs: 60_000,
    conditions:
      "soundtrack under dialogue (music ~5 dB below speech), noise (SNR ~10 dB), volume steps ±6 dB",
    speechDb: -24,
    noiseDb: -34,
    musicDb: -29,
    effectsDb: -32,
    levelRangeDb: 6,
  },
];

export function syntheticFilm(): FilmPlan {
  return planFilm(FILM_SEED, FILM_DURATION_MS);
}

/** The same film (timing and audio) with lines in a Zipf-distributed made-up language. */
export function wordyFilm(): FilmPlan {
  return planFilm(FILM_SEED, FILM_DURATION_MS, zipfLines(FILM_SEED + 1));
}

/** Renders one clip as the phone would hear it: TV content (+ reverb, volume steps) + room noise. */
export function renderClip(film: FilmPlan, spec: ClipSpec): Float32Array {
  const length = Math.round((spec.durationMs * CLIP_RATE) / 1000);
  const rng = createRng(FILM_SEED ^ spec.mediaStartMs);
  const tv = setLevel(
    renderSpeech(film.speech, CLIP_RATE, spec.mediaStartMs, length),
    spec.speechDb,
  );
  const extras = [
    spec.musicDb === undefined ? undefined : musicBed(rng, CLIP_RATE, length, spec.musicDb),
    spec.effectsDb === undefined ? undefined : effects(rng, CLIP_RATE, length, spec.effectsDb),
  ];
  for (const extra of extras)
    if (extra) for (let i = 0; i < length; i++) tv[i] = (tv[i] ?? 0) + (extra[i] ?? 0);
  if (spec.levelRangeDb > 0) levelChanges(tv, rng, CLIP_RATE, spec.levelRangeDb);
  const heard = reverb(tv, CLIP_RATE);
  const noise = roomNoise(rng, CLIP_RATE, length, spec.noiseDb);
  for (let i = 0; i < length; i++)
    heard[i] = Math.max(-1, Math.min(1, (heard[i] ?? 0) + (noise[i] ?? 0)));
  return heard;
}

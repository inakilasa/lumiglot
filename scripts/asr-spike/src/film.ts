// M5-T2 spike: accuracy + latency of "transcribe a short window, pick the right candidate".
import type { Cue } from "@lumiglot/core";
import { parseSubtitles } from "@lumiglot/subtitles";
import { matchTranscript } from "@lumiglot/sync";
import type { LoadedModel } from "./engine";
import { median, percentile, round, seededRandom, wordErrorRate } from "./metrics";

const RATE = 16_000;

export interface Utterance {
  startMs: number;
  endMs: number;
  text: string;
}

export interface Film {
  condition: string;
  audio: Float32Array;
  cues: Cue[];
  utterances: Utterance[];
}

export interface FilmPlan {
  windowsSec: number[];
  positions: number;
  werUtterances: number;
  seed: number;
}

export function parseFilm(
  condition: string,
  audio: Float32Array,
  srt: string,
  utterances: Utterance[],
): Film {
  return { condition, audio, cues: parseSubtitles(srt).cues, utterances };
}

const slice = (film: Film, fromMs: number, toMs: number): Float32Array =>
  film.audio.subarray(Math.round((fromMs / 1000) * RATE), Math.round((toMs / 1000) * RATE));

/**
 * True start + 4 wrong positions > 30 s away: the envelope's rival peaks are far apart
 * (ADR-0003); positions a few seconds apart share the same cues and the envelope already
 * resolves them, so ASR only has to tell distant regions apart and verify a lock.
 */
function candidatesFor(trueMs: number, durationMs: number, random: () => number): number[] {
  const far: number[] = [];
  while (far.length < 4) {
    const ms = random() * (durationMs - 15_000);
    if (Math.abs(ms - trueMs) > 30_000) far.push(ms);
  }
  return [trueMs, ...far].map(Math.round);
}

async function werRun(model: LoadedModel, film: Film, plan: FilmPlan) {
  const picked = film.utterances
    .filter((u) => u.endMs - u.startMs <= 15_000)
    .slice(0, plan.werUtterances);
  let errors = 0;
  let words = 0;
  const ms: number[] = [];
  for (const u of picked) {
    const { text, ms: took } = await model.transcribe(slice(film, u.startMs - 200, u.endMs + 200));
    const n = u.text.split(/\s+/).length;
    errors += wordErrorRate(u.text, text) * n;
    words += n;
    ms.push(took / ((u.endMs - u.startMs + 400) / 1000));
  }
  return {
    utterances: picked.length,
    wer: round(errors / words, 3),
    msPerAudioSecond: round(median(ms)),
  };
}

async function windowRun(model: LoadedModel, film: Film, windowSec: number, plan: FilmPlan) {
  const random = seededRandom(plan.seed + windowSec);
  const durationMs = (film.audio.length / RATE) * 1000;
  const latencies: number[] = [];
  const trials = [];
  for (let i = 0; i < plan.positions; i++) {
    const startMs = Math.round(15_000 + random() * (durationMs - 30_000 - windowSec * 1000));
    const candidates = candidatesFor(startMs, durationMs, random);
    const { text, ms } = await model.transcribe(slice(film, startMs, startMs + windowSec * 1000));
    latencies.push(ms);
    const match = matchTranscript(text, film.cues, candidates, { windowMs: windowSec * 1000 });
    const trueScore = match.scores[0]?.score ?? 0;
    const wrongScore = Math.max(...match.scores.slice(1).map((c) => c.score));
    const picked = match.mediaStartMs === null ? "abstain" : match.mediaStartMs === startMs;
    trials.push({
      startMs,
      text,
      picked: picked === "abstain" ? picked : picked ? "right" : "wrong",
      trueScore: round(trueScore, 2),
      wrongScore: round(wrongScore, 2),
    });
  }
  return {
    windowSec,
    right: trials.filter((t) => t.picked === "right").length,
    wrong: trials.filter((t) => t.picked === "wrong").length,
    abstain: trials.filter((t) => t.picked === "abstain").length,
    medianMs: round(median(latencies)),
    p90Ms: round(percentile(latencies, 0.9)),
    trials,
  };
}

export async function runFilm(model: LoadedModel, film: Film, plan: FilmPlan) {
  const wer = await werRun(model, film, plan);
  const windows = [];
  for (const windowSec of plan.windowsSec)
    windows.push(await windowRun(model, film, windowSec, plan));
  return { condition: film.condition, wer, windows };
}

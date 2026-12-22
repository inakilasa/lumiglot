import type { Cue } from "@lumiglot/core";
import type { EnvelopeCandidate } from "./align";
import type { Transcriber } from "./engine-types";
import {
  DEFAULT_MATCH_OPTIONS,
  matchTranscript,
  type TranscriptMatch,
  type TranscriptMatchOptions,
} from "./transcript-match";

/** A window of heard audio sent to ASR, with the envelope's guesses for where it sits. */
export interface AsrQuestion {
  /** Last `windowMs` of PCM heard when the question was asked. */
  pcm: Float32Array;
  windowMs: number;
  /** Media times of the ASR window start, one per envelope candidate (best first). */
  starts: number[];
  /**
   * The starts ASR may confirm: peaks already present at the previous checkpoint
   * (`persistentPeaks`). The others still compete for the margin.
   */
  persistent: number[];
  /** Audio heard (ms) at the end of `pcm`. */
  heardMs: number;
  /** Far-away positions also scored (`decoyStarts`); a decoy winning means abstain. */
  decoys: number[];
}

/**
 * Envelope candidates are starts of the aligned window (`alignedMs` long, ending at
 * `heardMs`); the ASR window is its last `asrMs`, so each start shifts by the difference.
 */
export function asrStarts(
  candidates: readonly EnvelopeCandidate[],
  alignedMs: number,
  asrMs: number,
): number[] {
  return candidates.map((c) => c.mediaStartMs + alignedMs - asrMs);
}

/** Decoys: how many, and how far from every candidate (text overlaps within ~window + slack). */
export const ASR_DECOYS = { count: 24, minDistanceMs: 30_000 };

/**
 * Film positions spread evenly over `[fromMs, toMs]`, away from every candidate. Scoring the
 * transcript there too tells how well these words fit *anywhere*: generic or repetitive
 * dialogue matches random scenes, and then a candidate winning is not evidence.
 */
export function decoyStarts(
  fromMs: number,
  toMs: number,
  starts: readonly number[],
  options = ASR_DECOYS,
): number[] {
  const step = (toMs - fromMs) / (options.count + 1);
  const decoys: number[] = [];
  for (let k = 1; k <= options.count && step > 0; k++) {
    const at = Math.round(fromMs + k * step);
    if (starts.every((s) => Math.abs(s - at) >= options.minDistanceMs)) decoys.push(at);
  }
  return decoys;
}

/** Envelope peaks of one checkpoint: media time at the window end, and audio heard then. */
export interface PeakSnapshot {
  heardMs: number;
  endsMs: number[];
}

/** How far (ms) a peak may move between checkpoints and still count as the same one. */
export const PEAK_PERSISTENCE_MS = 1_000;

/**
 * Peaks of `now` that were also peaks at the `previous` checkpoint, moved forward by the audio
 * heard in between (the film kept playing). The true position persists across checkpoints;
 * a chance peak of one window rarely does. In ms of media time at `now.heardMs`.
 */
export function persistentPeaks(
  previous: PeakSnapshot | undefined,
  now: PeakSnapshot,
  toleranceMs = PEAK_PERSISTENCE_MS,
): number[] {
  if (!previous) return [];
  const moved = previous.endsMs.map((end) => end + now.heardMs - previous.heardMs);
  return now.endsMs.filter((end) => moved.some((m) => Math.abs(m - end) <= toleranceMs));
}

/**
 * Why a peak confirmation (the follow loop's narrowed search, M5-T4f) did or did not pick: too
 * few different words, no peak matched well enough, two alike, a far-away decoy won, or the
 * best peak was not a peak at the previous checkpoint too.
 */
export type ConfirmReason =
  "chosen" | "few-words" | "low-score" | "low-margin" | "decoy" | "not-persistent";

export interface AsrAnswer {
  /** Media time at the end of the ASR window, or null when the matcher abstains. */
  mediaEndMs: number | null;
  score: number;
  margin: number;
  reason: ConfirmReason;
  /** Different words heard in the transcript. */
  words: number;
}

/**
 * Which candidate explains the transcript (ADR-0004), clearly better than the other candidates
 * and the decoys (one margin over all of them), and only if it is a persistent peak. Abstention (too few words, nothing
 * close enough, two candidates alike) is not a mismatch: the caller keeps listening.
 */
export function answerAsr(
  question: AsrQuestion,
  transcript: string,
  cues: readonly Cue[],
  options: Partial<TranscriptMatchOptions> = {},
): AsrAnswer {
  const match = matchTranscript(transcript, cues, [...question.starts, ...question.decoys], {
    ...options,
    windowMs: question.windowMs,
  });
  const start = match.mediaStartMs;
  const chosen = start !== null && question.persistent.some((p) => Math.abs(p - start) < 1);
  return {
    mediaEndMs: chosen ? start + question.windowMs : null,
    score: match.score,
    margin: match.margin,
    reason: chosen ? "chosen" : abstainReason(question, match, options),
    words: match.distinctWords,
  };
}

function abstainReason(
  question: AsrQuestion,
  match: TranscriptMatch,
  options: Partial<TranscriptMatchOptions>,
): Exclude<ConfirmReason, "chosen"> {
  const o = { ...DEFAULT_MATCH_OPTIONS, ...options };
  const start = match.mediaStartMs;
  if (start === null) {
    if (match.distinctWords < o.minWords) return "few-words";
    return match.score < o.minScore ? "low-score" : "low-margin";
  }
  return question.decoys.some((d) => Math.abs(d - start) < 1) ? "decoy" : "not-persistent";
}

/** A transcript match at least this good locks at once; weaker ones must repeat. */
export const STRONG_ASR_SCORE = 0.8;

/** A weak ASR pick waiting for a second window to agree: film time at `heardMs`. */
export interface AsrPick {
  mediaEndMs: number;
  heardMs: number;
}

/**
 * Lock on a strong pick, or on a weak one that repeats the previous weak pick (same film
 * position once moved by the audio heard in between). Chance matches of a few generic words
 * reach 0.5–0.7 but do not repeat at the same place in the next window.
 */
export function corroborate(
  pick: AsrPick & { score: number },
  previous: AsrPick | undefined,
  strongScore = STRONG_ASR_SCORE,
): { lock: boolean; pending: AsrPick } {
  const pending = { mediaEndMs: pick.mediaEndMs, heardMs: pick.heardMs };
  if (pick.score >= strongScore) return { lock: true, pending };
  const repeats =
    previous !== undefined &&
    Math.abs(previous.mediaEndMs + pick.heardMs - previous.heardMs - pick.mediaEndMs) <=
      PEAK_PERSISTENCE_MS;
  return { lock: repeats, pending };
}

/** Transcripts are untrusted port output: cap what the O(heard × expected) matcher reads. */
export const MAX_TRANSCRIPT_CHARS = 2_000;

/** One transcription, never rejecting: its text (capped, `""` if not a string) or its error. */
export function transcribeCapped(
  transcriber: Transcriber,
  pcm: Float32Array,
  language: string,
  signal: AbortSignal,
): Promise<{ text: string } | { error: unknown }> {
  return Promise.resolve()
    .then(() => transcriber.transcribe(pcm, language, signal))
    .then(
      (text) => ({ text: typeof text === "string" ? text.slice(0, MAX_TRANSCRIPT_CHARS) : "" }),
      (error: unknown) => ({ error }),
    );
}

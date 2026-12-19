import type { Cue } from "@lumiglot/core";
import { type AsrQuestion, decoyStarts, STRONG_ASR_SCORE } from "./asr-confirm";
import type { AsrVerdict, FollowAsrCheck } from "./follow-types";
import { matchTranscript, transcriptWords } from "./transcript-match";

/**
 * ASR inside the follow loop (M5-T4e). The question is never "where is the film?" but "which
 * of these few positions do the words heard belong to?": the lock against a mismatch's suspect,
 * or a resume guess against "the film never paused". Decoys spread over the film (as in
 * `locate`, ADR-0004 "Engine safeguards") keep generic words from proving anything.
 */

/** What the words say: hypothesis `index` explains them, none does, or no evidence. */
export type HypothesisVerdict =
  | { kind: "pick"; index: number; score: number }
  | { kind: "refuted"; score: number }
  | { kind: "abstain"; score: number };

/**
 * Judges a transcript against the question's hypotheses (`starts`) and decoys. A pick needs
 * the ADR-0004 rules (≥ 3 different words, score ≥ 0.5, 0.2 ahead of every other start and
 * decoy). `refuted`: enough different words were heard and no hypothesis reaches `minScore`
 * (the position is neither of them). Anything else abstains: no evidence either way.
 */
export function judgeHypotheses(
  question: AsrQuestion,
  transcript: string,
  cues: readonly Cue[],
): HypothesisVerdict {
  const starts = question.starts;
  const match = matchTranscript(transcript, cues, [...starts, ...question.decoys], {
    windowMs: question.windowMs,
  });
  const scores = match.scores.slice(0, starts.length).map((s) => s.score);
  const best = Math.max(...scores);
  const picked = match.mediaStartMs;
  const index = picked === null ? -1 : starts.indexOf(picked);
  if (index >= 0) return { kind: "pick", index, score: match.score };
  const words = new Set(transcriptWords(transcript)).size;
  if (words >= REFUTE_MIN_WORDS && best < REFUTE_BELOW_SCORE)
    return { kind: "refuted", score: best };
  return { kind: "abstain", score: best };
}

/** `refuted` needs at least this many different words (as many as a pick). */
const REFUTE_MIN_WORDS = 3;
/** ... and every hypothesis below the score a pick needs. */
const REFUTE_BELOW_SCORE = 0.5;

/** A pick this good decides alone; a weaker one needs a second, disjoint window to agree. */
export const strongPick = (v: HypothesisVerdict): boolean =>
  v.kind === "pick" && v.score >= STRONG_ASR_SCORE;

/**
 * The question for `pcm` (heard `[heardMs − windowMs, heardMs]`), hypotheses given as film
 * times at the window start. `filmWindowMs`: the window in film time (heard × the clock's
 * rate). Decoys over the whole film, away from every hypothesis.
 */
export function hypothesisQuestion(
  pcm: Float32Array,
  heardMs: number,
  filmWindowMs: number,
  starts: number[],
  filmEndMs: number,
): AsrQuestion {
  const decoys = decoyStarts(-filmWindowMs, filmEndMs - filmWindowMs, starts);
  return { pcm, windowMs: filmWindowMs, starts, persistent: starts, heardMs, decoys };
}

/** A question the follow loop sends to the transcriber. */
export interface FollowAsrQuestion extends AsrQuestion {
  check: FollowAsrCheck;
  /**
   * `MediaClock.version` when asked: an answer after a jump, freeze or resume is moot. For
   * `locate` the number of the search that asked (its lock does not depend on the clock): an
   * answer after that search ended is moot.
   */
  version: number;
  /**
   * Suspect checks: 0 = the latest window, 1 = the disjoint window before it (corroboration).
   * Always 0 for the other checks.
   */
  round: number;
}

export type AsrOutcome = { text: string } | { error: unknown };

/** The event's name for a verdict: hypothesis 0 is always where the clock puts the window. */
export function verdictName(v: HypothesisVerdict): AsrVerdict {
  if (v.kind !== "pick") return v.kind;
  return v.index === 0 ? "clock" : "other";
}

/**
 * Two hypotheses closer than this share cue words (window + the matcher's ±2 s slack on each
 * side): text cannot tell them apart, so ASR is not asked (the envelope resolves small offsets).
 */
export const minHypothesisGapMs = (asrMs: number): number => asrMs + 4_000;

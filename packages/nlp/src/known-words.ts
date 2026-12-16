// Known-word model (M4-T4): a status per lemma built from evidence, and the question the player
// asks of it: "is this lemma likely unknown to this learner?".
import type { Lexeme } from "@lumiglot/core";
import { CEFR_RANK_CUTOFF, type CefrLevel } from "./frequency";

export type LexemeStatus = Lexeme["status"];

/** FSRS-style review grade: 1 again, 2 hard, 3 good, 4 easy. */
export type ReviewGrade = 1 | 2 | 3 | 4;

/** Something that tells us how well the learner knows a lemma. */
export type WordEvidence =
  | { kind: "placement"; known: boolean }
  | { kind: "mark"; status: LexemeStatus }
  | { kind: "review"; grade: ReviewGrade }
  | { kind: "exposure" };

/** `evidence` at or above this means "known" unless the learner said otherwise. */
export const KNOWN_THRESHOLD = 10;
/** Seeing a word without looking it up is weak evidence: on its own it never proves "known". */
export const EXPOSURE_CAP = KNOWN_THRESHOLD - 1;
/** Stored evidence stops growing here, so a long-known word can still be failed back. */
export const MAX_EVIDENCE = 100;

const REVIEW_POINTS: Readonly<Record<ReviewGrade, number>> = { 1: 0, 2: 1, 3: 3, 4: 5 };

/** The lemma key used for lexeme ids and lookups: trimmed and lower case. */
export function lemmaKey(lemma: string): string {
  return lemma.trim().toLowerCase();
}

export function lexemeId(lang: string, lemma: string): string {
  return `${lang}:${lemmaKey(lemma)}`;
}

function blank(lang: string, lemma: string, now: number): Lexeme {
  const key = lemmaKey(lemma);
  return { id: lexemeId(lang, key), lang, lemma: key, status: "new", evidence: 0, updatedAt: now };
}

function clamp(evidence: number): number {
  return Math.max(0, Math.min(MAX_EVIDENCE, Math.round(evidence)));
}

/** Status implied by evidence alone, for lexemes the learner has not marked by hand. */
function statusFromScore(evidence: number, reviewed: boolean): LexemeStatus {
  if (evidence >= KNOWN_THRESHOLD) return "known";
  return reviewed ? "learning" : "new";
}

function applyMark(current: Lexeme, status: LexemeStatus): Lexeme {
  const evidence =
    status === "known" ? Math.max(current.evidence, KNOWN_THRESHOLD) : current.evidence;
  return { ...current, status, evidence: clamp(evidence), explicit: true };
}

function applyReview(current: Lexeme, grade: ReviewGrade): Lexeme {
  // A failed review halves the score and puts the word back in learning, even after a "known" mark.
  if (grade === 1) {
    return {
      ...current,
      status: "learning",
      evidence: clamp(current.evidence / 2),
      explicit: false,
    };
  }
  const evidence = clamp(current.evidence + REVIEW_POINTS[grade]);
  return { ...current, evidence, status: statusFromScore(evidence, true), explicit: false };
}

function applyPlacement(current: Lexeme, known: boolean): Lexeme {
  const evidence = known ? Math.max(current.evidence, KNOWN_THRESHOLD) : 0;
  return { ...current, evidence, status: known ? "known" : "new" };
}

function applyExposure(current: Lexeme): Lexeme {
  if (current.evidence >= EXPOSURE_CAP) return current;
  return { ...current, evidence: current.evidence + 1 };
}

/**
 * New lexeme state after one piece of evidence. Pure: `current` is not changed.
 * - A hand mark always wins and stays until the next mark or a review.
 * - "ignored" lexemes only change by hand.
 * - Placement and exposure never override a hand mark.
 */
export function applyEvidence(
  current: Lexeme | undefined,
  evidence: WordEvidence,
  ctx: { lang: string; lemma: string; now: number },
): Lexeme {
  const base = current ?? blank(ctx.lang, ctx.lemma, ctx.now);
  if (evidence.kind === "mark") return { ...applyMark(base, evidence.status), updatedAt: ctx.now };
  if (base.status === "ignored" && base.explicit === true) return base;
  if (evidence.kind === "review")
    return { ...applyReview(base, evidence.grade), updatedAt: ctx.now };
  if (base.explicit === true) return base;
  const next =
    evidence.kind === "placement" ? applyPlacement(base, evidence.known) : applyExposure(base);
  return next === base ? base : { ...next, updatedAt: ctx.now };
}

/** What `isLikelyUnknown` needs to know about a learner. */
export interface KnownWordProfile {
  level: CefrLevel;
  /** Stored lexemes of the target language, keyed by `lemmaKey`. */
  lexemes: ReadonlyMap<string, Pick<Lexeme, "status" | "evidence" | "explicit">>;
  /** Frequency rank of a lemma (1 = most common), from the language pack. */
  frequencyRank(lemma: string): number | undefined;
}

/** Builds the lookup map for `KnownWordProfile.lexemes`; rows of other languages are skipped. */
export function lexemeMap(lang: string, lexemes: readonly Lexeme[]): Map<string, Lexeme> {
  const map = new Map<string, Lexeme>();
  for (const lexeme of lexemes) {
    if (lexeme.lang === lang) map.set(lemmaKey(lexeme.lemma), lexeme);
  }
  return map;
}

function guessFromFrequency(key: string, profile: KnownWordProfile): boolean {
  const rank = profile.frequencyRank(key);
  return rank === undefined || rank > CEFR_RANK_CUTOFF[profile.level];
}

/**
 * Whether the learner probably does not know `lemma`. What we stored about the lemma wins:
 * known/ignored → no, learning → yes, new → yes when the learner or the placement test said so.
 * A "new" row that only holds exposures (evidence > 0) proves nothing either way, so it falls back,
 * like a lemma with no row, to its frequency rank against the CEFR level (unlisted = unknown).
 */
export function isLikelyUnknown(lemma: string, profile: KnownWordProfile): boolean {
  const key = lemmaKey(lemma);
  if (key === "") return false;
  const lexeme = profile.lexemes.get(key);
  if (lexeme === undefined) return guessFromFrequency(key, profile);
  if (lexeme.status === "known" || lexeme.status === "ignored") return false;
  if (lexeme.status === "learning") return true;
  if (lexeme.explicit === true || lexeme.evidence === 0) return true;
  return guessFromFrequency(key, profile);
}

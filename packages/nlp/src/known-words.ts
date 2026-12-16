// Known-word model (M4-T4): a status per lemma built from evidence, and the question the player
// asks of it: "is this lemma likely unknown to this learner?".
//
// Status meaning:
//   new      no real evidence yet (maybe a few exposures); the frequency guess decides
//   learning the learner does not know it yet (placement said so, a review, or a hand mark)
//   known    enough evidence, or a hand mark
//   ignored  hand mark: never highlight (names, noise)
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
/** Same limit as the storage schema (`lexemeSchema.lemma`). */
export const MAX_LEMMA_LENGTH = 200;

const REVIEW_POINTS: Readonly<Record<ReviewGrade, number>> = { 1: 0, 2: 1, 3: 3, 4: 5 };

/** The lemma key used for lexeme ids and lookups: NFC, trimmed, lower case. */
export function lemmaKey(lemma: string): string {
  return lemma.normalize("NFC").trim().toLowerCase();
}

export function lexemeId(lang: string, lemma: string): string {
  return `${lang}:${lemmaKey(lemma)}`;
}

function blank(lang: string, lemma: string, now: number): Lexeme {
  const key = lemmaKey(lemma);
  if (key === "" || key.length > MAX_LEMMA_LENGTH) {
    throw new RangeError(`Lemma must be 1-${MAX_LEMMA_LENGTH} characters`);
  }
  return { id: lexemeId(lang, key), lang, lemma: key, status: "new", evidence: 0, updatedAt: now };
}

function clamp(evidence: number): number {
  return Math.max(0, Math.min(MAX_EVIDENCE, Math.round(evidence)));
}

function markedEvidence(current: number, status: LexemeStatus): number {
  // Keep evidence consistent with the mark, so the next review does not flip it straight back.
  if (status === "known") return Math.max(current, KNOWN_THRESHOLD);
  if (status === "ignored") return current;
  return Math.min(current, KNOWN_THRESHOLD - 1);
}

function applyMark(current: Lexeme, status: LexemeStatus): Lexeme {
  return { ...current, status, evidence: markedEvidence(current.evidence, status), explicit: true };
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
  // Only a failure demotes a known word; a pass promotes once the score is high enough.
  const known = current.status === "known" || evidence >= KNOWN_THRESHOLD;
  return { ...current, evidence, status: known ? "known" : "learning", explicit: false };
}

function applyPlacement(current: Lexeme, known: boolean): Lexeme {
  // Placement is a quick guess: it only decides words we had no real evidence about yet.
  if (current.status !== "new") return current;
  return known
    ? { ...current, status: "known", evidence: Math.max(current.evidence, KNOWN_THRESHOLD) }
    : { ...current, status: "learning", evidence: 0 };
}

function applyExposure(current: Lexeme): Lexeme {
  if (current.evidence >= EXPOSURE_CAP) return current;
  return { ...current, evidence: current.evidence + 1 };
}

function apply(base: Lexeme, evidence: WordEvidence): Lexeme {
  if (evidence.kind === "mark") return applyMark(base, evidence.status);
  if (base.status === "ignored") return base;
  if (evidence.kind === "review") return applyReview(base, evidence.grade);
  if (base.explicit === true) return base;
  if (evidence.kind === "placement") return applyPlacement(base, evidence.known);
  return applyExposure(base);
}

/**
 * New lexeme state after one piece of evidence. Pure: `current` is not changed, and an
 * unchanged result is `current` itself. Precedence, strongest first:
 * 1. a hand mark always applies;
 * 2. an "ignored" lexeme only changes by hand;
 * 3. a review always applies and clears the hand mark (the learner is studying the word again);
 * 4. while a hand mark stands, placement and exposure are ignored;
 * 5. placement only decides "new" lexemes; exposure adds weak evidence up to `EXPOSURE_CAP`.
 * Throws a RangeError when a new lexeme would get an empty or overlong lemma.
 */
export function applyEvidence(
  current: Lexeme | undefined,
  evidence: WordEvidence,
  ctx: { lang: string; lemma: string; now: number },
): Lexeme {
  const base = current ?? blank(ctx.lang, ctx.lemma, ctx.now);
  const next = apply(base, evidence);
  return next === base && current !== undefined ? current : { ...next, updatedAt: ctx.now };
}

/** What `isLikelyUnknown` needs to know about a learner. */
export interface KnownWordProfile {
  level: CefrLevel;
  /** Stored lexemes of the target language, keyed by `lemmaKey`. */
  lexemes: ReadonlyMap<string, Pick<Lexeme, "status" | "explicit">>;
  /** Frequency rank of a lemma (1 = most common), from the language pack. */
  frequencyRank(lemma: string): number | undefined;
}

/**
 * Builds the lookup map for `KnownWordProfile.lexemes`. Rows of other languages are skipped;
 * when two rows share a lemma key, the most recently updated one wins.
 */
export function lexemeMap(lang: string, lexemes: readonly Lexeme[]): Map<string, Lexeme> {
  const map = new Map<string, Lexeme>();
  for (const lexeme of lexemes) {
    if (lexeme.lang !== lang) continue;
    const key = lemmaKey(lexeme.lemma);
    const seen = map.get(key);
    if (seen === undefined || lexeme.updatedAt > seen.updatedAt) map.set(key, lexeme);
  }
  return map;
}

function guessFromFrequency(key: string, profile: KnownWordProfile): boolean {
  const rank = profile.frequencyRank(key);
  return rank === undefined || rank > CEFR_RANK_CUTOFF[profile.level];
}

/**
 * Whether the learner probably does not know `lemma`. What we stored wins: known/ignored → no,
 * learning → yes, new marked by hand → yes. A "new" row without a hand mark (only exposures)
 * proves nothing, so, like a lemma with no row, it is guessed from its frequency rank against
 * the CEFR level (unlisted = unknown).
 */
export function isLikelyUnknown(lemma: string, profile: KnownWordProfile): boolean {
  const key = lemmaKey(lemma);
  if (key === "") return false;
  const lexeme = profile.lexemes.get(key);
  if (lexeme === undefined) return guessFromFrequency(key, profile);
  if (lexeme.status === "known" || lexeme.status === "ignored") return false;
  if (lexeme.status === "learning" || lexeme.explicit === true) return true;
  return guessFromFrequency(key, profile);
}

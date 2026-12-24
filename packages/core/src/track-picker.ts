// Ranks subtitle candidates so the UI can preselect the most likely match (M2-T7).
import type { SubtitleCandidate } from "./providers/types";

export interface PickPreferences {
  /** Learners usually want plain subtitles; set true to prefer SDH/hearing-impaired tracks. */
  hearingImpaired?: boolean;
  /** Frame rate of the user's video, when known (from a previous track or the catalog). */
  fps?: number;
}

export interface RankedCandidate {
  candidate: SubtitleCandidate;
  score: number;
}

const WEIGHTS = { downloads: 0.4, rating: 0.2, hearingImpaired: 0.2, fps: 0.2 } as const;
// Strict on purpose: 23.976 vs 24 fps is only 0.1%, but drifts ~7 s over a 2 h film.
const FPS_TOLERANCE = 0.01;
const RUNTIME_WEIGHT = 0.5;

function downloadsScore(downloads: number | undefined): number {
  if (downloads === undefined || !(downloads > 0)) return 0;
  return Math.min(Math.log10(downloads + 1) / 6, 1);
}

function ratingScore(rating: number | undefined): number {
  // OpenSubtitles reports 0 for "no votes": treat it as unrated, not as bad.
  if (rating === undefined || !(rating > 0)) return 0.5;
  return Math.min(rating, 10) / 10;
}

function hearingImpairedScore(value: boolean | undefined, wanted: boolean): number {
  if (value === undefined) return 0.5;
  return value === wanted ? 1 : 0;
}

function fpsScore(candidateFps: number | undefined, videoFps: number | undefined): number {
  if (videoFps === undefined || candidateFps === undefined) return 0.5;
  return Math.abs(candidateFps - videoFps) <= FPS_TOLERANCE ? 1 : 0;
}

export function scoreCandidate(candidate: SubtitleCandidate, prefs: PickPreferences = {}): number {
  const score =
    WEIGHTS.downloads * downloadsScore(candidate.downloads) +
    WEIGHTS.rating * ratingScore(candidate.rating) +
    WEIGHTS.hearingImpaired *
      hearingImpairedScore(candidate.hearingImpaired, prefs.hearingImpaired ?? false) +
    WEIGHTS.fps * fpsScore(candidate.fps, prefs.fps);
  return Math.round(score * 1000) / 1000;
}

/** Best first; ties keep the provider's order. */
export function rankCandidates(
  candidates: readonly SubtitleCandidate[],
  prefs: PickPreferences = {},
): RankedCandidate[] {
  return candidates
    .map((candidate, index) => ({ candidate, score: scoreCandidate(candidate, prefs), index }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ candidate, score }) => ({ candidate, score }));
}

/**
 * After download: how well the subtitle length fits the runtime (1 = good, 0 = wrong cut/episode).
 * Subtitles usually end a few minutes before the credits finish.
 */
export function runtimeFit(lastCueEndMs: number, runtimeMin: number): number {
  if (!(lastCueEndMs > 0) || !(runtimeMin > 0)) return 0.5;
  const ratio = lastCueEndMs / (runtimeMin * 60_000);
  if (ratio >= 0.8 && ratio <= 1.02) return 1;
  const distance = ratio < 0.8 ? 0.8 - ratio : ratio - 1.02;
  return Math.max(0, Math.round((1 - distance * 4) * 1000) / 1000);
}

/**
 * Re-ranks after downloading some candidates: blends in how well each one's length fits the
 * runtime (see runtimeFit). Candidates without a fit keep a neutral 0.5.
 */
export function rerankWithRuntime(
  ranked: readonly RankedCandidate[],
  fitById: ReadonlyMap<string, number>,
): RankedCandidate[] {
  return ranked
    .map((entry, index) => {
      const fit = fitById.get(entry.candidate.id) ?? 0.5;
      const score = (1 - RUNTIME_WEIGHT) * entry.score + RUNTIME_WEIGHT * fit;
      return { candidate: entry.candidate, score: Math.round(score * 1000) / 1000, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ candidate, score }) => ({ candidate, score }));
}

/**
 * Automatic pick (M7d-T1). The best candidate is "clearly good" only when ALL hold:
 * - its language is the wanted one (base language, so "pt-BR" matches "pt");
 * - the provider reported a download count of at least `AUTO_MIN_DOWNLOADS` (many people used it);
 * - it is not a hearing-impaired track (learners want the plain dialogue);
 * - its rating, when it has one (0 = no votes), is at least `AUTO_MIN_RATING`.
 * Missing download data is never "good": we would be guessing. Anything else shows the list.
 */
export const AUTO_MIN_DOWNLOADS = 500;
export const AUTO_MIN_RATING = 6;

export type AutoPickRefusal = "no-candidates" | "wrong-language" | "missing-data" | "weak";

export type AutoPickDecision =
  { ok: true; candidate: SubtitleCandidate } | { ok: false; reason: AutoPickRefusal };

const baseLanguage = (lang: string) => lang.split("-")[0]?.toLowerCase() ?? "";

/** Looks only at the first entry of an already ranked list. */
export function decideAutoPick(
  ranked: readonly RankedCandidate[],
  wantedLang: string,
): AutoPickDecision {
  const best = ranked[0]?.candidate;
  if (!best) return { ok: false, reason: "no-candidates" };
  if (baseLanguage(best.lang) !== baseLanguage(wantedLang))
    return { ok: false, reason: "wrong-language" };
  if (best.downloads === undefined || !Number.isFinite(best.downloads))
    return { ok: false, reason: "missing-data" };
  const rated = best.rating !== undefined && best.rating > 0;
  const good =
    best.downloads >= AUTO_MIN_DOWNLOADS &&
    best.hearingImpaired !== true &&
    (!rated || (best.rating ?? 0) >= AUTO_MIN_RATING);
  return good ? { ok: true, candidate: best } : { ok: false, reason: "weak" };
}

/** True when the subtitle length is plausible for the runtime, or when either is unknown. */
export function lengthFitsRuntime(lastCueEndMs: number, runtimeMin: number | undefined): boolean {
  if (runtimeMin === undefined || !(runtimeMin > 0) || !(lastCueEndMs > 0)) return true;
  return runtimeFit(lastCueEndMs, runtimeMin) >= 0.6;
}

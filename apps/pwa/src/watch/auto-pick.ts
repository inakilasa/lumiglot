// Automatic subtitle pick (M7d-T1): search, decide with the rule in core, download, check the length,
// save. Pure orchestration over injected steps so races, quota and retries are testable without a network.
import {
  type AutoPickRefusal,
  decideAutoPick,
  lengthFitsRuntime,
  type RankedCandidate,
  type StoredTrack,
  type SubtitleCandidate,
} from "@lumiglot/core";
import type { FetchedTrack, Selection } from "./flow";

export interface AutoDeps {
  search(selection: Selection, lang: string): Promise<RankedCandidate[]>;
  findStored(candidate: SubtitleCandidate): Promise<StoredTrack | undefined>;
  fetchTrack(candidate: SubtitleCandidate): Promise<FetchedTrack>;
  store(selection: Selection, fetched: FetchedTrack): Promise<StoredTrack>;
  /** False once the learner chose another film, went back or cancelled: nothing may be saved or shown. */
  isCurrent(): boolean;
  /** A download is starting: lets the screen say what it is doing. */
  onDownload?(candidate: SubtitleCandidate): void;
}

/** Downloads one title may use on its own: the pick, one retry for a wrong length, one native track. */
export interface Budget {
  study: number;
  retry: number;
  native: number;
}
export const newBudget = (): Budget => ({ study: 1, retry: 1, native: 1 });

export type ListReason = AutoPickRefusal | "length" | "failed";

export type StudyOutcome =
  | { kind: "picked"; track: StoredTrack; candidate: SubtitleCandidate; ranked: RankedCandidate[] }
  | { kind: "list"; ranked: RankedCandidate[]; reason: ListReason; error?: unknown }
  | { kind: "stale" };

const STALE = { kind: "stale" } as const;

/** Runtime to compare with: a film's own, or the episode's; a whole series has no single length. */
export function knownRuntimeMin({ details, episode }: Selection): number | undefined {
  return episode ? episode.runtimeMin : details.kind === "movie" ? details.runtimeMin : undefined;
}

const lastEnd = (cues: readonly { endMs: number }[]) => cues[cues.length - 1]?.endMs ?? 0;

type Attempt =
  | { status: "ok"; track: StoredTrack }
  | { status: "misfit" }
  | { status: "no-budget" }
  | { status: "failed"; error: unknown }
  | { status: "stale" };

async function attempt(
  selection: Selection,
  candidate: SubtitleCandidate,
  deps: AutoDeps,
  budget: Budget,
  kind: "study" | "retry",
): Promise<Attempt> {
  const runtime = knownRuntimeMin(selection);
  try {
    const stored = await deps.findStored(candidate);
    if (!deps.isCurrent()) return { status: "stale" };
    if (stored) {
      return lengthFitsRuntime(lastEnd(stored.cues), runtime)
        ? { status: "ok", track: stored }
        : { status: "misfit" };
    }
    if (budget[kind] <= 0) return { status: "no-budget" };
    budget[kind] -= 1;
    deps.onDownload?.(candidate);
    const fetched = await deps.fetchTrack(candidate);
    if (!deps.isCurrent()) return { status: "stale" };
    if (!lengthFitsRuntime(lastEnd(fetched.cues), runtime)) return { status: "misfit" };
    const track = await deps.store(selection, fetched);
    return deps.isCurrent() ? { status: "ok", track } : { status: "stale" };
  } catch (error) {
    return deps.isCurrent() ? { status: "failed", error } : { status: "stale" };
  }
}

/** Search errors propagate (nothing to list); everything after the search ends in an outcome. */
export async function autoPickStudy(
  selection: Selection,
  lang: string,
  deps: AutoDeps,
  budget: Budget,
): Promise<StudyOutcome> {
  const ranked = await deps.search(selection, lang);
  if (!deps.isCurrent()) return STALE;
  const first = decideAutoPick(ranked, lang);
  if (!first.ok) return { kind: "list", ranked, reason: first.reason };
  let result = await attempt(selection, first.candidate, deps, budget, "study");
  let candidate = first.candidate;
  if (result.status === "misfit") {
    // At most one more candidate, and only a clearly good one.
    const second = decideAutoPick(ranked.slice(1), lang);
    if (second.ok) {
      candidate = second.candidate;
      result = await attempt(selection, candidate, deps, budget, "retry");
    }
  }
  if (result.status === "stale") return STALE;
  if (result.status === "ok") return { kind: "picked", track: result.track, candidate, ranked };
  if (result.status === "failed")
    return { kind: "list", ranked, reason: "failed", error: result.error };
  return { kind: "list", ranked, reason: result.status === "misfit" ? "length" : "failed" };
}

export type NativeOutcome = { kind: "found"; fetched: FetchedTrack } | { kind: "none" };

/**
 * The learner's-language track. Never throws and never blocks the film: any failure, a weak
 * result or an exhausted budget just means "none". `studyStored` resolves once the study pick
 * knows whether its track is already saved with a native line (then nothing is downloaded).
 */
export async function autoPickNative(
  selection: Selection,
  nativeLang: string,
  deps: Pick<AutoDeps, "search" | "fetchTrack" | "isCurrent">,
  budget: Budget,
  alreadyHasNative: Promise<boolean>,
): Promise<NativeOutcome> {
  try {
    const ranked = await deps.search(selection, nativeLang);
    const decision = decideAutoPick(ranked, nativeLang);
    if (!deps.isCurrent() || !decision.ok || budget.native <= 0) return { kind: "none" };
    if (await alreadyHasNative) return { kind: "none" };
    if (!deps.isCurrent()) return { kind: "none" };
    budget.native -= 1;
    const fetched = await deps.fetchTrack(decision.candidate);
    return deps.isCurrent() ? { kind: "found", fetched } : { kind: "none" };
  } catch {
    return { kind: "none" };
  }
}

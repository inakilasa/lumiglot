// Steps of the subtitle search that change the state: finishing, failing, the manual list and picks.
import type { RankedCandidate, StoredTrack, SubtitleCandidate } from "@lumiglot/core";
import {
  fetchTrack,
  findStoredTrack,
  findTracks,
  flowError,
  flowErrorDetail,
  type Selection,
  selectionTitle,
  storeFetched,
  uploadTrack,
} from "./flow";
import { attachFetchedNative } from "./native";
import type { Run } from "./runner";
import { titleKey } from "./search-deps";
import { NO_NATIVE, type SearchCtx } from "./search-state";
import { rememberChoice } from "./session-memory";
import { rememberLang } from "./study-lang";

export function fail(ctx: SearchCtx, error: unknown, ranked?: RankedCandidate[] | null): void {
  ctx.patch({
    phase: "list",
    working: null,
    error: flowError(error),
    detail: flowErrorDetail(error),
    ...(ranked ? { ranked } : {}),
  });
}

/** Pairs the learner's-language cues, once fetched, with the saved study track. */
export function attachNative(ctx: SearchCtx, track: StoredTrack, selRun: Run): void {
  if (track.native) return;
  void ctx.nativeFound.current.then(async (found) => {
    if (!selRun.isCurrent() || ctx.currentTrackId.current !== track.id) return;
    if (found.kind === "none") return ctx.patch({ native: "missing" });
    try {
      const updated = await attachFetchedNative(track, found.fetched);
      // The learner may have picked another track while this was being saved.
      if (!selRun.isCurrent() || ctx.currentTrackId.current !== track.id) return;
      ctx.patch({ track: updated, native: "added" });
      ctx.latest.current.options.onTrackUpdate(updated);
    } catch {
      ctx.patch({ native: "missing" });
    }
  });
}

export function finish(
  ctx: SearchCtx,
  track: StoredTrack,
  candidate: SubtitleCandidate | null,
  ranked: RankedCandidate[] | null,
  selRun: Run,
): void {
  const { selection } = ctx.latest.current.options;
  if (selection) rememberChoice(titleKey(selection), { lang: track.lang, candidate });
  rememberLang(track.lang);
  ctx.currentTrackId.current = track.id;
  ctx.setState((s) => ({
    ...s,
    phase: "done",
    track,
    chosen: candidate,
    ranked: ranked ?? s.ranked,
    reason: null,
    error: null,
    detail: null,
    working: null,
  }));
  attachNative(ctx, track, selRun);
}

export async function openList(ctx: SearchCtx, selection: Selection, forLang: string) {
  const run = ctx.stepRun.current.start();
  ctx.patch({ phase: "searching", error: null, detail: null, reason: null });
  try {
    const ranked = await findTracks(selection, forLang, run.signal);
    if (run.isCurrent()) ctx.patch({ phase: "list", ranked });
  } catch (error) {
    if (run.isCurrent()) fail(ctx, error);
  }
}

/** A step the learner asked for: it replaces whatever ran before and only the newest may land. */
export async function manual(
  ctx: SearchCtx,
  working: string | null,
  work: (run: Run) => Promise<{ track: StoredTrack; candidate: SubtitleCandidate | null }>,
) {
  const selRun = ctx.selRunNow.current;
  if (!selRun) return;
  const run = ctx.stepRun.current.start();
  const isCurrent = () => run.isCurrent() && selRun.isCurrent();
  ctx.patch({ phase: "downloading", working, error: null, detail: null, reason: null });
  try {
    const { track, candidate } = await work({ signal: run.signal, isCurrent });
    if (isCurrent()) finish(ctx, track, candidate, null, selRun);
  } catch (error) {
    if (isCurrent()) fail(ctx, error);
  }
}

export const pick = (ctx: SearchCtx, selection: Selection, ranked: RankedCandidate) =>
  manual(ctx, ranked.candidate.release, async (run) => {
    const stored = await findStoredTrack(ranked.candidate);
    if (stored) return { track: stored, candidate: ranked.candidate };
    const fetched = await fetchTrack(ranked.candidate, run.signal);
    // Nothing is saved for a film the learner already left.
    if (!run.isCurrent()) throw new Error("stale");
    return { track: await storeFetched(selection, fetched), candidate: ranked.candidate };
  });

export const upload = (ctx: SearchCtx, selection: Selection, file: File) =>
  manual(ctx, file.name, async () => ({
    track: await uploadTrack(file, ctx.latest.current.lang, selectionTitle(selection)),
    candidate: null,
  }));

export function cancel(ctx: SearchCtx): void {
  ctx.stepRun.current.cancel();
  ctx.setState((s) => ({
    ...s,
    phase: "list",
    ranked: s.ranked ?? [],
    reason: "cancelled",
    working: null,
    error: null,
    detail: null,
  }));
}

export function resetNative(ctx: SearchCtx): void {
  ctx.nativeFound.current = Promise.resolve(NO_NATIVE);
}

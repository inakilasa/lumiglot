// The automatic pick of the subtitle step (M7d-T1): remembered track first, then search and decide.
import type { SubtitleCandidate } from "@lumiglot/core";
import { autoPickNative, autoPickStudy, type StudyOutcome } from "./auto-pick";
import type { Selection } from "./flow";
import { deferred, type Run } from "./runner";
import { realDeps } from "./search-deps";
import { IDLE, type SearchCtx } from "./search-state";
import { fail, finish, resetNative } from "./search-steps";
import { budgetFor, rememberedChoice } from "./session-memory";

/** Starts the learner's-language search in parallel; resolves what the study track already has. */
function startNative(
  ctx: SearchCtx,
  selection: Selection,
  wanted: string,
  key: string,
  deps: ReturnType<typeof realDeps>,
  studyKnown: Promise<boolean>,
) {
  const { options: o } = ctx.latest.current;
  ctx.nativeFound.current = o.wantsNative(wanted)
    ? autoPickNative(selection, o.nativeLang, deps, budgetFor(key), studyKnown)
    : Promise.resolve({ kind: "none" as const });
}

function interpret(ctx: SearchCtx, outcome: StudyOutcome, selRun: Run, isCurrent: () => boolean) {
  if (outcome.kind === "stale" || !isCurrent()) return;
  if (outcome.kind === "picked")
    return finish(ctx, outcome.track, outcome.candidate, outcome.ranked, selRun);
  ctx.patch({ phase: "list", ranked: outcome.ranked, reason: outcome.reason });
  if (outcome.error) fail(ctx, outcome.error);
}

export async function runAuto(ctx: SearchCtx, selection: Selection, key: string, selRun: Run) {
  const { options: o } = ctx.latest.current;
  resetNative(ctx); // never reuse another film's native cues
  const run = ctx.stepRun.current.start();
  const isCurrent = () => selRun.isCurrent() && run.isCurrent();
  const deps = realDeps({ signal: run.signal, isCurrent }, (c) =>
    ctx.patch({ phase: "downloading", working: c.release }),
  );
  const studyKnown = deferred<boolean>();
  const remembered = rememberedChoice(key);
  const wanted = remembered?.lang ?? ctx.latest.current.lang;
  if (remembered) ctx.setLang(remembered.lang);
  const stored = remembered?.candidate
    ? await deps.findStored(remembered.candidate).catch(() => undefined)
    : undefined;
  if (!isCurrent()) return;
  if (stored) return finish(ctx, stored, remembered?.candidate ?? null, null, selRun);
  ctx.patch({ ...IDLE, phase: "searching", native: o.wantsNative(wanted) ? "searching" : "off" });
  startNative(ctx, selection, wanted, key, deps, studyKnown.promise);
  const guarded = {
    ...deps,
    findStored: async (c: SubtitleCandidate) => {
      const found = await deps.findStored(c);
      studyKnown.resolve(Boolean(found?.native));
      return found;
    },
  };
  try {
    const outcome = await autoPickStudy(selection, wanted, guarded, budgetFor(key));
    studyKnown.resolve(false);
    interpret(ctx, outcome, selRun, isCurrent);
  } catch (error) {
    studyKnown.resolve(false);
    if (isCurrent()) fail(ctx, error);
  }
}

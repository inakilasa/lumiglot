// The subtitle step of the watch flow (M7d-T1): finds, picks and saves the study track on its own,
// searches the learner's-language track in parallel, and keeps the manual list as the way to change.
import type { RankedCandidate, StoredTrack } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { Selection } from "./flow";
import { createRunner, type Run } from "./runner";
import { runAuto } from "./search-auto";
import { titleKey } from "./search-deps";
import {
  IDLE,
  type NativeState,
  NO_NATIVE,
  type Options,
  type Phase,
  type SearchCtx,
  type SearchState,
  type WatchContext,
} from "./search-state";
import { cancel, openList, pick, resetNative, upload } from "./search-steps";
import { rememberLang } from "./study-lang";

export type { NativeState, Phase, SearchState, WatchContext };

export function useSubtitleSearch(options: Options) {
  const [lang, setLang] = useState(options.resume?.context.lang ?? options.startLang);
  const [state, setState] = useState<SearchState>(() =>
    options.resume
      ? {
          ...IDLE,
          phase: "searching",
          track: options.resume.track,
          chosen: options.resume.context.candidate,
        }
      : IDLE,
  );
  const latest = useRef({ options, state, lang });
  latest.current = { options, state, lang };
  const selectionRun = useRef(createRunner());
  const stepRun = useRef(createRunner());
  const nativeFound = useRef(Promise.resolve(NO_NATIVE));
  const started = useRef<string | null>(null);
  const selRunNow = useRef<Run | null>(null);
  const currentTrackId = useRef<string | null>(null);
  const patch = (next: Partial<SearchState>) => setState((s) => ({ ...s, ...next }));
  const ctx: SearchCtx = {
    latest,
    selectionRun,
    stepRun,
    nativeFound,
    selRunNow,
    currentTrackId,
    patch,
    setState,
    setLang,
  };

  const selectionKey = options.selection ? titleKey(options.selection) : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new film is the only trigger; everything else is read from `latest`
  useEffect(() => {
    const { selection, resume } = latest.current.options;
    if (!selection || selectionKey === null) {
      started.current = null;
      selectionRun.current.cancel();
      stepRun.current.cancel();
      resetNative(ctx);
      setState(IDLE);
      return;
    }
    if (started.current === selectionKey) return;
    started.current = selectionKey;
    const selRun = selectionRun.current.start();
    selRunNow.current = selRun;
    if (resume) void openList(ctx, selection, resume.context.lang);
    else void runAuto(ctx, selection, selectionKey, selRun);
  }, [selectionKey]);

  const changeLang = (selection: Selection, next: string) => {
    setLang(next);
    rememberLang(next);
    void openList(ctx, selection, next);
  };

  return {
    state,
    lang,
    pick: (selection: Selection, ranked: RankedCandidate) => pick(ctx, selection, ranked),
    upload: (selection: Selection, file: File) => upload(ctx, selection, file),
    changeLang,
    cancel: () => cancel(ctx),
    /** Leaves the list and keeps the track in use. */
    keep: () => setState((s) => (s.track ? { ...s, phase: "done", error: null, detail: null } : s)),
    replaceTrack: (track: StoredTrack) => patch({ track }),
    openList: (selection: Selection) => openList(ctx, selection, latest.current.lang),
  };
}

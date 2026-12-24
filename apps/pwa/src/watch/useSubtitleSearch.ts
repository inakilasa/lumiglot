// The subtitle step of the watch flow (M7d-T1): finds, picks and saves the study track on its own,
// searches the learner's-language track in parallel, and keeps the manual list as the way to change.
import type { RankedCandidate, StoredTrack, SubtitleCandidate } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n/i18n";
import {
  autoPickNative,
  autoPickStudy,
  type ListReason,
  type NativeOutcome,
  type StudyOutcome,
} from "./auto-pick";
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
import { createRunner, deferred, type Run } from "./runner";
import { realDeps, titleKey } from "./search-deps";
import { budgetFor, rememberChoice, rememberedChoice } from "./session-memory";
import { rememberLang } from "./study-lang";

export type Phase = "idle" | "searching" | "downloading" | "list" | "done";
export type NativeState = "off" | "searching" | "added" | "missing";

/** What the player needs to offer "change subtitles" later. */
export interface WatchContext {
  selection: Selection;
  lang: string;
  candidate: SubtitleCandidate | null;
}

export interface SearchState {
  phase: Phase;
  ranked: RankedCandidate[] | null;
  reason: ListReason | "cancelled" | null;
  error: MessageKey | null;
  detail: string | null;
  /** The track in use (null for an own file) and its saved copy. */
  chosen: SubtitleCandidate | null;
  track: StoredTrack | null;
  native: NativeState;
  /** What is being downloaded, for the status line. */
  working: string | null;
}

const IDLE: SearchState = {
  phase: "idle",
  ranked: null,
  reason: null,
  error: null,
  detail: null,
  chosen: null,
  track: null,
  native: "off",
  working: null,
};

interface Options {
  selection: Selection | null;
  startLang: string;
  nativeLang: string;
  wantsNative: (studyLang: string) => boolean;
  /** Coming back from the player to change the subtitles: show the list, pick nothing. */
  resume?: { context: WatchContext; track: StoredTrack };
  /** A native line landed after the player opened (or any later change to the saved track). */
  onTrackUpdate: (track: StoredTrack) => void;
}

const NO_NATIVE: NativeOutcome = { kind: "none" };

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
  const nativeFound = useRef<Promise<NativeOutcome>>(Promise.resolve(NO_NATIVE));
  const started = useRef<string | null>(null);
  const selRunNow = useRef<Run | null>(null);
  // Set at once (state lands a render later): a native line only joins the track still in use.
  const currentTrackId = useRef<string | null>(null);
  const patch = (next: Partial<SearchState>) => setState((s) => ({ ...s, ...next }));

  const fail = (error: unknown, ranked?: RankedCandidate[] | null) =>
    patch({
      phase: "list",
      working: null,
      error: flowError(error),
      detail: flowErrorDetail(error),
      ...(ranked ? { ranked } : {}),
    });

  /** Pairs the learner's-language cues, once fetched, with the saved study track. */
  const attachNative = (track: StoredTrack, selRun: Run) => {
    if (track.native) return;
    void nativeFound.current.then(async (found) => {
      if (!selRun.isCurrent() || currentTrackId.current !== track.id) return;
      if (found.kind === "none") return patch({ native: "missing" });
      try {
        const updated = await attachFetchedNative(track, found.fetched);
        // The learner may have picked another track while this was being saved.
        if (!selRun.isCurrent() || currentTrackId.current !== track.id) return;
        patch({ track: updated, native: "added" });
        latest.current.options.onTrackUpdate(updated);
      } catch {
        patch({ native: "missing" });
      }
    });
  };

  const finish = (
    track: StoredTrack,
    candidate: SubtitleCandidate | null,
    ranked: RankedCandidate[] | null,
    selRun: Run,
  ) => {
    const { selection } = latest.current.options;
    if (selection) rememberChoice(titleKey(selection), { lang: track.lang, candidate });
    rememberLang(track.lang);
    currentTrackId.current = track.id;
    setState((s) => ({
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
    attachNative(track, selRun);
  };

  const selectionKey = options.selection ? titleKey(options.selection) : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new film is the only trigger; everything else is read from `latest`
  useEffect(() => {
    const { selection, resume } = latest.current.options;
    if (!selection || selectionKey === null) {
      started.current = null;
      selectionRun.current.cancel();
      stepRun.current.cancel();
      nativeFound.current = Promise.resolve(NO_NATIVE);
      setState(IDLE);
      return;
    }
    if (started.current === selectionKey) return;
    started.current = selectionKey;
    const selRun = selectionRun.current.start();
    selRunNow.current = selRun;
    if (resume) void openList(selection, resume.context.lang);
    else void runAuto(selection, selectionKey, selRun);
  }, [selectionKey]);

  async function runAuto(selection: Selection, key: string, selRun: Run) {
    const { options: o } = latest.current;
    nativeFound.current = Promise.resolve(NO_NATIVE); // never reuse another film's native cues
    const run = stepRun.current.start();
    const isCurrent = () => selRun.isCurrent() && run.isCurrent();
    const deps = realDeps({ signal: run.signal, isCurrent }, (c) =>
      patch({ phase: "downloading", working: c.release }),
    );
    const budget = budgetFor(key);
    const studyKnown = deferred<boolean>();
    const remembered = rememberedChoice(key);
    const wanted = remembered?.lang ?? latest.current.lang;
    if (remembered) setLang(remembered.lang);
    const stored = remembered?.candidate
      ? await deps.findStored(remembered.candidate).catch(() => undefined)
      : undefined;
    if (!isCurrent()) return;
    if (stored) return finish(stored, remembered?.candidate ?? null, null, selRun);
    patch({ ...IDLE, phase: "searching", native: o.wantsNative(wanted) ? "searching" : "off" });
    nativeFound.current = o.wantsNative(wanted)
      ? autoPickNative(selection, o.nativeLang, deps, budget, studyKnown.promise)
      : Promise.resolve(NO_NATIVE);
    const guarded = {
      ...deps,
      findStored: async (c: SubtitleCandidate) => {
        const found = await deps.findStored(c);
        studyKnown.resolve(Boolean(found?.native));
        return found;
      },
    };
    let outcome: StudyOutcome;
    try {
      outcome = await autoPickStudy(selection, wanted, guarded, budget);
    } catch (error) {
      studyKnown.resolve(false);
      if (isCurrent()) fail(error);
      return;
    }
    studyKnown.resolve(false);
    if (outcome.kind === "stale" || !isCurrent()) return;
    if (outcome.kind === "picked")
      return finish(outcome.track, outcome.candidate, outcome.ranked, selRun);
    patch({ phase: "list", ranked: outcome.ranked, reason: outcome.reason });
    if (outcome.error) fail(outcome.error);
  }

  async function openList(selection: Selection, forLang: string) {
    const run = stepRun.current.start();
    patch({ phase: "searching", error: null, detail: null, reason: null });
    try {
      const ranked = await findTracks(selection, forLang, run.signal);
      if (run.isCurrent()) patch({ phase: "list", ranked });
    } catch (error) {
      if (run.isCurrent()) fail(error);
    }
  }

  /** A step the learner asked for: it replaces whatever ran before and only the newest may land. */
  async function manual(
    working: string | null,
    work: (run: Run) => Promise<{ track: StoredTrack; candidate: SubtitleCandidate | null }>,
  ) {
    const selRun = selRunNow.current;
    if (!selRun) return;
    const run = stepRun.current.start();
    const isCurrent = () => run.isCurrent() && selRun.isCurrent();
    patch({ phase: "downloading", working, error: null, detail: null, reason: null });
    try {
      const { track, candidate } = await work({ signal: run.signal, isCurrent });
      if (isCurrent()) finish(track, candidate, null, selRun);
    } catch (error) {
      if (isCurrent()) fail(error);
    }
  }

  const pick = (selection: Selection, ranked: RankedCandidate) =>
    manual(ranked.candidate.release, async (run) => {
      const stored = await findStoredTrack(ranked.candidate);
      if (stored) return { track: stored, candidate: ranked.candidate };
      const fetched = await fetchTrack(ranked.candidate, run.signal);
      // Nothing is saved for a film the learner already left.
      if (!run.isCurrent()) throw new Error("stale");
      return { track: await storeFetched(selection, fetched), candidate: ranked.candidate };
    });

  const upload = (selection: Selection, file: File) =>
    manual(file.name, async () => ({
      track: await uploadTrack(file, latest.current.lang, selectionTitle(selection)),
      candidate: null,
    }));

  const changeLang = (selection: Selection, next: string) => {
    setLang(next);
    rememberLang(next);
    void openList(selection, next);
  };

  const cancel = () => {
    stepRun.current.cancel();
    setState((s) => ({
      ...s,
      phase: "list",
      ranked: s.ranked ?? [],
      reason: "cancelled",
      working: null,
      error: null,
      detail: null,
    }));
  };

  /** Leaves the list and keeps the track in use. */
  const keep = () =>
    setState((s) => (s.track ? { ...s, phase: "done", error: null, detail: null } : s));

  return {
    state,
    lang,
    pick,
    upload,
    changeLang,
    cancel,
    keep,
    replaceTrack: (track: StoredTrack) => patch({ track }),
    openList: (selection: Selection) => openList(selection, latest.current.lang),
  };
}

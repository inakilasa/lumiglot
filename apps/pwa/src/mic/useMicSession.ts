import type { Cue } from "@lumiglot/core";
import type { SyncDiagnostics, SyncProbe, SyncSessionEvent } from "@lumiglot/sync";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { TranscriberHooks } from "../asr/asr-runtime-types";
import type { CrashStage } from "../asr/crash-guard";
import type { WhisperTranscriber } from "../asr/whisper";
import {
  type ListenNote,
  type ListenPhase,
  type Rejection,
  runOnMic,
  sessionStep,
  toEngineRejection,
} from "./mic-session";

export interface MicSessionOptions {
  cues: readonly Cue[];
  language: string;
  batterySaver: boolean;
  createTranscriber: (hooks: TranscriberHooks) => WhisperTranscriber | undefined;
  /** The stage the previous page died in with the model in memory (then no model is used). */
  asrCrash?: CrashStage | undefined;
  onClock: (mediaMs: number, running: boolean) => void;
}

export interface Launch {
  diag: SyncDiagnostics;
  probe: SyncProbe;
  rejection?: Rejection;
}

/**
 * One listening session at a time: `launch` starts it (a search when given a rejection),
 * `replace` drops the current one so its late events are ignored, and the page being hidden
 * stops it. Only the current session's events reach the UI and the clock.
 */
export function useMicSession(options: MicSessionOptions) {
  const [phase, setPhase] = useState<ListenPhase>("idle");
  const [note, setNote] = useState<ListenNote | null>(null);
  const [asrFailed, setAsrFailed] = useState(false);
  /** The rejection of a search that ended without a lock: "Identify again" retries it. */
  const [retry, setRetry] = useState<Rejection | null>(null);
  const controller = useRef<AbortController | null>(null);
  const hidden = useRef(false);
  const latest = useRef(options);
  latest.current = options;
  useReleaseOnHide(controller, hidden);

  /** Stops the current session; nothing it reports later is applied. */
  const replace = useCallback(() => {
    const old = controller.current;
    controller.current = null;
    old?.abort();
  }, []);

  const ui = useRef({ setPhase, setNote, setRetry, setAsrFailed }).current; // setters are stable
  const launch = useCallback(
    (what: Launch) => startSession({ controller, hidden, latest, ui }, what),
    [ui],
  );

  /** A manual sync. During a search it wins (true: the search stopped); after one, the note goes. */
  const yieldToManual = useCallback((): boolean => {
    setRetry(null);
    if (phase !== "searching") {
      setNote((n) => (n === "search-not-found" || n === "search-stopped" ? null : n));
      return false;
    }
    replace();
    setPhase("idle");
    setNote("manual-won");
    return true;
  }, [phase, replace]);

  const running = useCallback(() => controller.current !== null, []);
  const stop = useCallback(() => controller.current?.abort(), []);
  return { phase, note, asrFailed, retry, launch, replace, stop, running, yieldToManual };
}

interface SessionContext {
  controller: RefObject<AbortController | null>;
  hidden: RefObject<boolean>;
  latest: RefObject<MicSessionOptions>;
  ui: {
    setPhase: (phase: ListenPhase) => void;
    setNote: (note: ListenNote | null) => void;
    setRetry: (retry: Rejection | null) => void;
    setAsrFailed: (failed: boolean) => void;
  };
}

/** Starts one session; only while it is `controller.current` do its events reach the UI. */
function startSession({ controller, hidden, latest, ui }: SessionContext, what: Launch) {
  const { diag, probe, rejection } = what;
  const own = new AbortController();
  controller.current = own;
  hidden.current = false;
  ui.setNote(null);
  ui.setRetry(null);
  ui.setAsrFailed(false);
  ui.setPhase(rejection ? "searching" : "locating");
  const apply = (event: SyncSessionEvent) => {
    if (controller.current !== own) return; // a replaced or stopped session
    const step = sessionStep(event, rejection !== undefined, hidden.current);
    if (step.clock) latest.current.onClock(step.clock.mediaTimeMs, step.clock.running);
    if (step.phase) ui.setPhase(step.phase);
    if (step.note !== undefined) ui.setNote(step.note);
    if (event.kind !== "stopped") return;
    diag.setEnvironment({ "session.stop": event.reason });
    controller.current = null;
    if (rejection && step.note !== null) ui.setRetry(rejection);
  };
  const { cues, language, batterySaver, createTranscriber, asrCrash } = latest.current;
  diag.setEnvironment({ "asr.previousCrash": asrCrash ?? "none" });
  const current = () => controller.current === own; // a stopped session's model reports late
  const transcriber = createTranscriber({
    onUnavailable() {
      if (!current()) return;
      diag.setEnvironment({ "asr.load": "failed" });
      ui.setAsrFailed(true);
    },
    onFacts: (facts) => current() && diag.setEnvironment(facts),
  });
  const rejected = rejection && toEngineRejection(rejection);
  const run = { cues, language, batterySaver, transcriber, diag, probe, signal: own.signal };
  void runOnMic({ ...run, apply, ...(rejected ? { rejected } : {}) });
}

/** The phone locks or the page hides (and on unmount): the microphone is released. */
function useReleaseOnHide(
  controller: RefObject<AbortController | null>,
  hidden: RefObject<boolean>,
) {
  useEffect(() => {
    const onVisibility = (event?: Event) => {
      const pageHiding = event?.type === "pagehide";
      if (document.visibilityState !== "hidden" && !pageHiding) return;
      hidden.current = true;
      controller.current?.abort();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onVisibility);
      const own = controller.current;
      controller.current = null; // late events of this session are ignored
      own?.abort();
    };
  }, [controller, hidden]);
}

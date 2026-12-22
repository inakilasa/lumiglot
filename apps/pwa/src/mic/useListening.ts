import type { Cue } from "@lumiglot/core";
import { runSyncSession, SyncDiagnostics, SyncEngine, type SyncSessionEvent } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WhisperTranscriber } from "../asr/whisper";
import { createBrowserAudioSource, micProblem } from "./browser-mic";

export type ListenPhase = "idle" | "locating" | "following" | "film-paused";
/** Why listening is off (or a warning while it is on): shown next to the controls. */
export type ListenNote =
  "denied" | "unavailable" | "not-found" | "idle" | "hidden" | "audio-ended" | "lost";

interface Options {
  cues: readonly Cue[];
  language: string;
  batterySaver: boolean;
  /** Speech model, when downloaded; without it only the sound pattern is used. */
  createTranscriber: (onLoadError: () => void) => WhisperTranscriber | undefined;
  /** Film time the player's clock should take (and whether it runs). */
  onClock: (mediaMs: number, running: boolean) => void;
}

/**
 * Starts/stops the sync session on this phone's microphone (opened only after the user taps
 * start, released on stop, unmount, or when the page is hidden, i.e. the phone locks).
 */
export function useListening({
  cues,
  language,
  batterySaver,
  createTranscriber,
  onClock,
}: Options) {
  const [phase, setPhase] = useState<ListenPhase>("idle");
  const [note, setNote] = useState<ListenNote | null>(null);
  /** The speech model could not start: listening goes on without it (kept apart from `note`). */
  const [asrFailed, setAsrFailed] = useState(false);
  /** On-device diagnostics of the latest session (kept after it stops, for the report). */
  const [diagnostics, setDiagnostics] = useState<SyncDiagnostics | null>(null);
  const controller = useRef<AbortController | null>(null);
  const hidden = useRef(false);
  const latest = useRef(onClock);
  latest.current = onClock;

  const stop = useCallback(() => controller.current?.abort(), []);

  const start = useCallback(() => {
    if (controller.current || document.visibilityState === "hidden") return;
    const own = new AbortController();
    controller.current = own;
    hidden.current = false;
    setNote(null);
    setAsrFailed(false);
    const diag = new SyncDiagnostics();
    setDiagnostics(diag);
    const apply = (event: SyncSessionEvent) => {
      if (controller.current !== own) return;
      if (event.kind === "locating") setPhase("locating");
      else if (event.kind === "locked") {
        setNote(null);
        setPhase("following");
      } else if (event.kind === "lost") setNote("lost");
      else if (event.kind === "clock") {
        setNote(null);
        setPhase(event.running ? "following" : "film-paused");
        latest.current(event.mediaTimeMs, event.running);
      } else {
        diag.setEnvironment({ "session.stop": event.reason });
        controller.current = null;
        setPhase("idle");
        setNote(stopNote(event, hidden.current));
      }
    };
    const transcriber = createTranscriber(() => {
      diag.setEnvironment({ "asr.load": "failed" });
      if (controller.current === own) setAsrFailed(true);
    });
    void runOnMic({ cues, language, batterySaver, transcriber, diag, signal: own.signal, apply });
  }, [cues, language, batterySaver, createTranscriber]);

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
  }, []);

  return { phase, note, asrFailed, diagnostics, start, stop, listening: phase !== "idle" };
}

interface MicRun {
  cues: readonly Cue[];
  language: string;
  batterySaver: boolean;
  transcriber: WhisperTranscriber | undefined;
  diag: SyncDiagnostics;
  signal: AbortSignal;
  apply: (event: SyncSessionEvent) => void;
}

/** One sync session on the browser mic, reporting to `diag`; disposes the transcriber after. */
function runOnMic({ cues, language, batterySaver, transcriber, diag, signal, apply }: MicRun) {
  diag.setEnvironment({
    language,
    cues: cues.length,
    batterySaver,
    "asr.model": transcriber ? "ready" : "not downloaded",
  });
  const audio = createBrowserAudioSource((facts) => diag.setEnvironment(facts));
  const engine = new SyncEngine(transcriber ? { audio, transcriber } : { audio });
  return runSyncSession({
    engine,
    cues,
    language,
    signal,
    batterySaver,
    onEvent: apply,
    probe: diag.probe,
  }).finally(() => {
    transcriber?.dispose().catch(() => undefined);
  });
}

function stopNote(
  event: Extract<SyncSessionEvent, { kind: "stopped" }>,
  wasHidden: boolean,
): ListenNote | null {
  if (event.reason === "aborted") return wasHidden ? "hidden" : null;
  if (event.reason === "error") return micProblem(event.error);
  return event.reason;
}

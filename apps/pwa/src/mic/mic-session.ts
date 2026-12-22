import type { Cue } from "@lumiglot/core";
import {
  type RejectedPosition,
  runSyncSession,
  type SyncDiagnostics,
  SyncEngine,
  type SyncProbe,
  type SyncSessionEvent,
} from "@lumiglot/sync";
import type { WhisperTranscriber } from "../asr/whisper";
import { createBrowserAudioSource, micProblem } from "./browser-mic";

/** `searching`: "Identify again" is looking for the film; the subtitle clock is on hold. */
export type ListenPhase = "idle" | "locating" | "following" | "film-paused" | "searching";
/** Why listening is off (or a warning while it is on): shown next to the controls. */
export type ListenNote =
  | "denied"
  | "unavailable"
  | "not-found"
  | "idle"
  | "hidden"
  | "audio-ended"
  | "lost"
  /** A search after "Identify again" ended without a lock: the clock stays on hold. */
  | "search-not-found"
  | "search-stopped"
  /** The learner synced by hand during the search: that wins, the search stopped. */
  | "manual-won";

/**
 * A rejected position as the UI keeps it: in wall time, because `performance.now()` (the
 * engine's clock) can stop while the phone is locked and a retry may come after that.
 */
export interface Rejection {
  mediaTimeMs: number;
  atWallMs: number;
  /** The clock was running at the tap (the film seemed to be playing). */
  playing: boolean;
}

/** The engine's view of `rejection`, on its clock (`performance.now`) at `nowMs`. */
export function toEngineRejection(
  rejection: Rejection,
  nowMs = performance.now(),
  wallNowMs = Date.now(),
): RejectedPosition {
  const { mediaTimeMs, playing } = rejection;
  return { mediaTimeMs, playing, atMs: nowMs - Math.max(0, wallNowMs - rejection.atWallMs) };
}

interface Step {
  phase?: ListenPhase;
  /** undefined: leave the note as it is. */
  note?: ListenNote | null;
  clock?: { mediaTimeMs: number; running: boolean };
}

/** How one session event changes the UI. A search keeps its phase until it locks. */
export function sessionStep(event: SyncSessionEvent, search: boolean, wasHidden: boolean): Step {
  if (event.kind === "locating") return { phase: search ? "searching" : "locating" };
  if (event.kind === "locked") return { phase: "following", note: null };
  if (event.kind === "lost") return { note: "lost" };
  if (event.kind === "clock") {
    const { mediaTimeMs, running } = event;
    return {
      phase: running ? "following" : "film-paused",
      note: null,
      clock: { mediaTimeMs, running },
    };
  }
  return { phase: "idle", note: stopNote(event, wasHidden, search) };
}

export interface MicRun {
  cues: readonly Cue[];
  language: string;
  batterySaver: boolean;
  transcriber: WhisperTranscriber | undefined;
  diag: SyncDiagnostics;
  probe: SyncProbe;
  signal: AbortSignal;
  apply: (event: SyncSessionEvent) => void;
  rejected?: RejectedPosition;
}

/** One sync session on the browser mic, reporting to `diag`; disposes the transcriber after. */
export function runOnMic({
  cues,
  language,
  batterySaver,
  transcriber,
  diag,
  probe,
  ...run
}: MicRun) {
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
    signal: run.signal,
    batterySaver,
    onEvent: run.apply,
    probe,
    ...(run.rejected ? { rejected: run.rejected } : {}),
  }).finally(() => {
    transcriber?.dispose().catch(() => undefined);
  });
}

function stopNote(
  event: Extract<SyncSessionEvent, { kind: "stopped" }>,
  wasHidden: boolean,
  search: boolean,
): ListenNote | null {
  if (event.reason === "aborted") {
    if (wasHidden) return "hidden";
    return search ? "search-stopped" : null;
  }
  if (event.reason === "error") return micProblem(event.error);
  if (search && event.reason === "not-found") return "search-not-found";
  return event.reason;
}

// The shape of the subtitle step's state (M7d-T1), shared by the hook and its helpers.
import type { RankedCandidate, StoredTrack, SubtitleCandidate } from "@lumiglot/core";
import type { MessageKey } from "../i18n/i18n";
import type { ListReason, NativeOutcome } from "./auto-pick";
import type { Selection } from "./flow";
import type { createRunner, Run } from "./runner";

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

export const IDLE: SearchState = {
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

export interface Options {
  selection: Selection | null;
  startLang: string;
  nativeLang: string;
  wantsNative: (studyLang: string) => boolean;
  /** Coming back from the player to change the subtitles: show the list, pick nothing. */
  resume?: { context: WatchContext; track: StoredTrack };
  /** A native line landed after the player opened (or any later change to the saved track). */
  onTrackUpdate: (track: StoredTrack) => void;
}

export const NO_NATIVE: NativeOutcome = { kind: "none" };

/** The mutable bits the hook owns and its helpers (search-steps, search-auto) work on. */
export interface SearchCtx {
  latest: { current: { options: Options; state: SearchState; lang: string } };
  selectionRun: { current: ReturnType<typeof createRunner> };
  stepRun: { current: ReturnType<typeof createRunner> };
  nativeFound: { current: Promise<NativeOutcome> };
  selRunNow: { current: Run | null };
  /** Set at once (state lands a render later): a native line only joins the track still in use. */
  currentTrackId: { current: string | null };
  patch: (next: Partial<SearchState>) => void;
  setState: (update: (s: SearchState) => SearchState) => void;
  setLang: (lang: string) => void;
}

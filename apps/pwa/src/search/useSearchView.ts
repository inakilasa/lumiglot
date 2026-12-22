import type { Cue } from "@lumiglot/core";
import type { SyncProbe } from "@lumiglot/sync";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { initialSearchState, searchReducer } from "./search-state";

/** How long the found place stays on screen before the subtitles alone remain (ms). */
export const LOCK_HOLD_MS = 1_700;

/**
 * Turns one session's probe events into the search view state. `tee` wraps the diagnostics
 * probe; only the newest session's events count, so a replaced session cannot leak into the
 * next search. The film length is the last cue's end.
 */
export function useSearchView(cues: readonly Cue[], hasModel: boolean) {
  const [state, dispatch] = useReducer(searchReducer, undefined, () => initialSearchState());
  const token = useRef(0);
  /** `tee` just reset the state: the phase change it causes must not reset it again. */
  const justStarted = useRef(false);
  const filmMs = cues.reduce((end, cue) => Math.max(end, cue.endMs), 0);
  const latest = useRef({ filmMs, hasModel });
  latest.current = { filmMs, hasModel };

  const tee = useCallback((probe: SyncProbe): SyncProbe => {
    const own = ++token.current;
    justStarted.current = true;
    dispatch({ type: "start", filmMs: latest.current.filmMs, model: latest.current.hasModel });
    return (event) => {
      probe(event);
      if (token.current === own) dispatch({ type: "probe", event });
    };
  }, []);

  /**
   * Call on every phase change. A relocation after a lock (same session, no `tee`) starts a
   * fresh search; the phase change of a session `tee` just started does not, or events that
   * arrived in between would be wiped.
   */
  const settle = useCallback((relocating: boolean) => {
    const fresh = justStarted.current;
    justStarted.current = false;
    if (relocating && !fresh) {
      dispatch({ type: "start", filmMs: latest.current.filmMs, model: latest.current.hasModel });
    }
  }, []);

  /** The session ended (stop, manual sync): nothing it reports later is applied. */
  const invalidate = useCallback(() => {
    token.current += 1;
  }, []);

  const lockHeld = useLockHold(state.status === "locked");
  return { state, tee, settle, invalidate, lockHeld };
}

/** True from the lock for `LOCK_HOLD_MS`: the view lingers while the subtitles already run. */
function useLockHold(locked: boolean): boolean {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    if (!locked) return;
    const timer = setTimeout(() => setExpired(true), LOCK_HOLD_MS);
    return () => clearTimeout(timer);
  }, [locked]);
  return locked && !expired;
}

import type { Cue } from "@lumiglot/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { BlindView } from "./BlindControls";
import {
  type BlindState,
  blindCounts,
  canReveal,
  hide,
  INITIAL_BLIND,
  markAsked,
  observe,
  reveal,
} from "./blind";

/** Runs the pure blind state against the clock. Memory only: it ends with the film's session. */
export function useBlind(cues: readonly Cue[], timeMs: number, held: boolean, on: boolean) {
  const [state, setState] = useState<BlindState>(INITIAL_BLIND);
  useEffect(() => {
    if (on) setState((now) => observe(now, cues, timeMs, held));
    else setState((now) => hide(now));
  }, [on, cues, timeMs, held]);
  const view: BlindView = useMemo(
    () => ({
      revealed: state.revealed,
      canReveal: canReveal(cues, timeMs),
      onReveal: () => setState((now) => reveal(now, cues, timeMs)),
      onHide: () => setState(hide),
    }),
    [state.revealed, cues, timeMs],
  );
  const asked = useCallback((indices: readonly number[]) => {
    setState((now) => markAsked(now, indices));
  }, []);
  return { view, counts: blindCounts(state), asked };
}

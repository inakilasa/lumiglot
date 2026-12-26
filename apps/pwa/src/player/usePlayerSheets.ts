import { useCallback, useRef, useState } from "react";
import type { ListenPhase } from "../mic/mic-session";
import { opener, type SheetName } from "./Sheet";

/** Which panel is open under the player, and when it folds itself away. */
export function usePlayerSheets(onListenPhase: (phase: ListenPhase) => void) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [listening, setListening] = useState(false);
  const lastPhase = useRef<ListenPhase>("idle");
  const toggle = (name: SheetName) => setSheet((open) => (open === name ? null : name));
  const close = () => setSheet(null);
  // An error or a crash note in «Sync» is never folded away: it opens the panel.
  const onAttention = useCallback((attention: boolean) => {
    if (attention) setSheet("sync");
  }, []);
  const onPhase = (phase: ListenPhase) => {
    const was = lastPhase.current;
    lastPhase.current = phase;
    setListening(phase !== "idle");
    onListenPhase(phase);
    // The phone found the line: «Sync» has done its job, back to the film.
    const found = phase === "following" && (was === "locating" || was === "searching");
    if (found && sheet === "sync") {
      setSheet(null);
      opener("sync")?.focus();
    }
  };
  return { sheet, toggle, close, onAttention, listening, onPhase };
}

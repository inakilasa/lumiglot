import { useCallback, useState } from "react";

/**
 * Counts manual syncs (line, jump, nudge, play/pause) so a running "Identify again" search
 * yields to them (M7b-T5). `manual(action)` wraps a clock action to count it.
 */
export function useManualSyncs() {
  const [manualSyncs, setManualSyncs] = useState(0);
  const manual = useCallback(
    <A extends unknown[]>(action: (...args: A) => void) =>
      (...args: A) => {
        setManualSyncs((n) => n + 1);
        action(...args);
      },
    [],
  );
  return { manualSyncs, manual };
}

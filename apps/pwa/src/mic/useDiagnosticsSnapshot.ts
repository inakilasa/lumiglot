import type { DiagnosticsSnapshot, SyncDiagnostics } from "@lumiglot/sync";
import { useEffect, useState } from "react";

export const DIAGNOSTICS_REFRESH_MS = 1000;

/** Latest snapshot of `diagnostics`, refreshed every second while `active` (the view is open). */
export function useDiagnosticsSnapshot(
  diagnostics: SyncDiagnostics | null,
  active: boolean,
): DiagnosticsSnapshot | null {
  const [snapshot, setSnapshot] = useState<DiagnosticsSnapshot | null>(null);
  useEffect(() => {
    if (!diagnostics || !active) return;
    setSnapshot(diagnostics.snapshot());
    const timer = setInterval(() => setSnapshot(diagnostics.snapshot()), DIAGNOSTICS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [diagnostics, active]);
  return diagnostics ? snapshot : null;
}

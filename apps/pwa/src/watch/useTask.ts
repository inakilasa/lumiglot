import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n/i18n";
import { flowError, flowErrorDetail } from "./flow";

/**
 * Runs async steps; only the latest run may update state or return a value, and nothing
 * updates after unmount (the user moved on), so stale results never land on screen.
 */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const latest = useRef(0);
  useEffect(() => {
    latest.current = 0;
    return () => {
      latest.current = -1;
    };
  }, []);

  const run = useCallback(async <T>(task: () => Promise<T>): Promise<T | undefined> => {
    if (latest.current < 0) return undefined;
    const id = ++latest.current;
    setBusy(true);
    setError(null);
    setDetail(null);
    try {
      const result = await task();
      return id === latest.current ? result : undefined;
    } catch (caught) {
      if (id === latest.current) {
        setError(flowError(caught));
        setDetail(flowErrorDetail(caught));
      }
      return undefined;
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }, []);
  return { busy, error, detail, run };
}

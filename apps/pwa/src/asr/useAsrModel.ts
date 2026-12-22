import { ModelStoreError } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TranscriberHooks } from "./asr-runtime-types";
import { getAsrService } from "./asr-service";
import type { AsrService } from "./asr-types";

export type AsrErrorCode = "network" | "storage" | "unavailable";

export type AsrState =
  | { phase: "checking" }
  | { phase: "absent" }
  | { phase: "downloading"; done: number; total: number }
  | { phase: "ready" }
  | { phase: "error"; error: AsrErrorCode };

function errorCode(error: unknown): AsrErrorCode {
  if (error instanceof ModelStoreError) {
    return error.code === "quota" || error.code === "storage" ? "storage" : "network";
  }
  return "unavailable";
}

/** Download state of the on-device speech model, kept apart from the listening session. */
export function useAsrModel() {
  const [state, setState] = useState<AsrState>({ phase: "checking" });
  const [service, setService] = useState<AsrService | null>(null);
  const downloading = useRef<AbortController | null>(null);

  useEffect(() => {
    let current = true;
    getAsrService()
      .then(async (loaded) => {
        const status = await loaded.status();
        if (!current) return;
        setService(loaded);
        setState({ phase: status.complete ? "ready" : "absent" });
      })
      .catch(() => current && setState({ phase: "error", error: "unavailable" }));
    return () => {
      current = false;
      downloading.current?.abort();
    };
  }, []);

  const download = useCallback(async () => {
    if (!service || downloading.current) return;
    const own = new AbortController();
    downloading.current = own;
    setState({ phase: "downloading", done: 0, total: service.totalBytes });
    try {
      await service.download(
        (done, total) => !own.signal.aborted && setState({ phase: "downloading", done, total }),
        own.signal,
      );
      setState({ phase: "ready" });
    } catch (error) {
      setState(
        own.signal.aborted ? { phase: "absent" } : { phase: "error", error: errorCode(error) },
      );
    } finally {
      downloading.current = null;
    }
  }, [service]);

  useWarmModel(state.phase === "ready" ? service : null);

  const cancel = useCallback(() => downloading.current?.abort(), []);

  const remove = useCallback(async () => {
    if (!service) return;
    await service.remove().catch(() => undefined);
    setState({ phase: "absent" });
  }, [service]);

  const createTranscriber = useCallback(
    (hooks: TranscriberHooks) =>
      state.phase === "ready" ? service?.createTranscriber(hooks) : undefined,
    [state.phase, service],
  );

  return {
    state,
    service,
    totalBytes: service?.totalBytes ?? 0,
    download,
    cancel,
    remove,
    createTranscriber,
  };
}

/**
 * While listening is on screen with a downloaded model, the model loads in its worker and runs
 * one dummy window, so the first real window is not slowed by loading (the mic stays closed).
 */
function useWarmModel(service: AsrService | null) {
  useEffect(() => {
    if (!service) return;
    service.warm();
    return () => service.release();
  }, [service]);
}

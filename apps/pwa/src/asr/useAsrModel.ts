import { ModelStoreError } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TranscriberHooks } from "./asr-runtime-types";
import { getAsrService } from "./asr-service";
import type { AsrService } from "./asr-types";
import type { CrashStage } from "./crash-guard";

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
  /** The previous page died with the model in memory: sessions go without it until retried. */
  const [crashed, setCrashed] = useState<CrashStage | undefined>(undefined);
  const downloading = useRef<AbortController | null>(null);

  useEffect(() => {
    let current = true;
    getAsrService()
      .then(async (loaded) => {
        const status = await loaded.status();
        if (!current) return;
        setService(loaded);
        setCrashed(loaded.previousCrash());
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

  useReleaseOnClose(service);

  const cancel = useCallback(() => downloading.current?.abort(), []);

  const remove = useCallback(async () => {
    if (!service) return;
    await service.remove().catch(() => undefined);
    setCrashed(undefined);
    setState({ phase: "absent" });
  }, [service]);

  const retry = useCallback(() => {
    service?.clearCrash();
    setCrashed(undefined);
  }, [service]);

  const createTranscriber = useCallback(
    (hooks: TranscriberHooks) =>
      state.phase === "ready" && !crashed ? service?.createTranscriber(hooks) : undefined,
    [state.phase, service, crashed],
  );

  return {
    state,
    service,
    totalBytes: service?.totalBytes ?? 0,
    download,
    cancel,
    remove,
    crashed,
    retry,
    createTranscriber,
  };
}

/**
 * Nothing loads the model before the user starts listening (iPhone hotfix: loading it when the
 * player opened made iOS kill the page). Closing the player frees whatever a session loaded.
 */
function useReleaseOnClose(service: AsrService | null) {
  useEffect(() => {
    if (!service) return;
    return () => service.release();
  }, [service]);
}

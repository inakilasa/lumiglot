import type { AsrModelId } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import { type AsrState, asrState, errorCode, type Installed, look } from "./asr-model-state";
import type { TranscriberHooks } from "./asr-runtime-types";
import { getAsrService } from "./asr-service";
import type { AsrService } from "./asr-types";
import type { CrashStage } from "./crash-guard";

/**
 * Download state of the speech model for a film in `language`, kept apart from the listening
 * session. Never downloads by itself: `download` takes the offered model after the user's tap.
 */
export function useAsrModel(language: string) {
  const [service, setService] = useState<AsrService | null>(null);
  const [installed, setInstalled] = useState<Installed | null>(null);
  const [transfer, setTransfer] = useState<AsrState | null>(null); // downloading or failed
  /** The previous page died with the model in memory: sessions go without it until retried. */
  const [crashed, setCrashed] = useState<CrashStage | undefined>(undefined);
  const downloading = useRef<AbortController | null>(null);

  const refresh = useCallback(
    async (loaded: AsrService) => setInstalled(await look(loaded, language)),
    [language],
  );

  useEffect(() => {
    let current = true;
    setInstalled(null); // another film: nothing of the previous one's choice stays visible
    setTransfer(null);
    getAsrService()
      .then(async (loaded) => {
        const found = await look(loaded, language);
        if (!current) return;
        setService(loaded);
        setCrashed(loaded.previousCrash());
        setInstalled(found);
      })
      .catch(() => current && setTransfer({ phase: "error", error: "unavailable" }));
    return () => {
      current = false;
      downloading.current?.abort();
    };
  }, [language]);

  const offer = installed?.offer;
  const download = useCallback(async () => {
    if (!service || !offer || downloading.current) return;
    const own = new AbortController();
    downloading.current = own;
    setTransfer({ phase: "downloading", done: 0, total: offer.bytes });
    try {
      await service.download(
        offer.id,
        (done, total) => !own.signal.aborted && setTransfer({ phase: "downloading", done, total }),
        own.signal,
      );
      setTransfer(null);
    } catch (error) {
      setTransfer(own.signal.aborted ? null : { phase: "error", error: errorCode(error) });
    } finally {
      downloading.current = null;
      await refresh(service).catch(() => undefined);
    }
  }, [service, offer, refresh]);

  useReleaseOnClose(service);

  const cancel = useCallback(() => downloading.current?.abort(), []);
  const use = installed?.use;

  /** Deletes `id` (default: the model this film uses), or an installed one it does not use. */
  const remove = useCallback(
    async (id: AsrModelId | undefined = use) => {
      if (!service || !id || downloading.current) return; // never under a running download
      await service.remove(id).catch(() => undefined);
      setTransfer(null);
      setCrashed(undefined);
      await refresh(service).catch(() => undefined);
    },
    [service, use, refresh],
  );

  const retry = useCallback(() => {
    service?.clearCrash();
    setCrashed(undefined);
  }, [service]);

  const createTranscriber = useCallback(
    (hooks: TranscriberHooks) =>
      use && !crashed ? service?.createTranscriber(use, hooks) : undefined,
    [use, service, crashed],
  );

  const state = asrState(installed, transfer);

  return {
    state,
    service,
    /** The installed model sessions use. */
    use,
    /** The model offered for this film (absent when the best one is installed). */
    offer,
    /** Download of the offered model (progress or failure), also while another one is ready. */
    transfer,
    /** Installed models this film does not use (deletable here). */
    others: installed?.others ?? [],
    totalBytes: offer?.bytes ?? 0,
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

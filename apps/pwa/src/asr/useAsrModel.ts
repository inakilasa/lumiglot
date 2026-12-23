import type { AsrModelId } from "@lumiglot/sync";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { asrState, type Installed, look } from "./asr-model-state";
import type { TranscriberHooks } from "./asr-runtime-types";
import { getAsrService } from "./asr-service";
import type { AsrService } from "./asr-types";
import { gatherDevice } from "./fit/device";
import { slowdown } from "./fit/estimate";
import { fitFacts } from "./fit/fit-facts";
import type { ManualChoice } from "./fit/history";
import { useSpeedWatch } from "./fit/useSpeedWatch";
import { useModelDownload } from "./useModelDownload";

/**
 * The speech model for a film in `language`: what the app estimates fits this device and picks
 * (ADR-0008), kept apart from the listening session. Never downloads by itself: `download` takes
 * the offered model after the user's tap; `choose` is the user's own choice.
 */
export function useAsrModel(language: string) {
  const [service, setService] = useState<AsrService | null>(null);
  const [installed, setInstalled] = useState<Installed | null>(null);
  const refresh = useCallback(
    async (s: AsrService) => setInstalled(await look(s, language, await gatherDevice(s.cpuTiming))),
    [language],
  );
  const reload = useCallback(() => {
    if (service) void refresh(service).catch(() => undefined);
  }, [service, refresh]);
  const speed = useSpeedWatch(service, reload);
  const offer = installed?.offer;
  const transfer = useModelDownload(service, offer, refresh);
  const { setTransfer, downloading } = transfer;

  useEffect(() => {
    let current = true;
    setInstalled(null); // another film: nothing of the previous one's choice stays visible
    setTransfer(null);
    getAsrService()
      .then(async (loaded) => {
        const found = await look(loaded, language, await gatherDevice(loaded.cpuTiming));
        if (!current) return;
        setService(loaded);
        setInstalled(found);
      })
      .catch(() => current && setTransfer({ phase: "error", error: "unavailable" }));
    return () => {
      current = false;
      downloading.current?.abort();
    };
  }, [language, setTransfer, downloading]);

  useReleaseOnClose(service);
  const use = installed?.use;
  const edits = useHistoryEdits({ service, language, refresh, downloading, ...speed, setTransfer });
  const createTranscriber = useTranscriber(service, use, installed, speed);

  return {
    state: asrState(installed, transfer.transfer),
    service,
    /** The installed model sessions use. */
    use,
    /** The model offered for this film (absent when the pick is installed or no model fits). */
    offer,
    /** The chooser's full answer (pick, reason, every candidate's estimate). */
    choice: installed?.choice,
    device: installed?.device,
    /** Download of the offered model (progress or failure), also while another one is ready. */
    transfer: transfer.transfer,
    /** Installed models this film does not use (deletable here). */
    others: installed?.others ?? [],
    totalBytes: offer?.bytes ?? 0,
    download: transfer.download,
    cancel: transfer.cancel,
    ...edits,
    /** Where the previous page died with a model in memory ("stage (model)"), for diagnostics. */
    previousCrash: crashLine(service),
    slow: speed.slow,
    dismissSlow: speed.dismissSlow,
    createTranscriber,
  };
}

/** A session's transcriber on the model in use, with the fit lines and the speed check. */
function useTranscriber(
  service: AsrService | null,
  use: AsrModelId | undefined,
  installed: Installed | null,
  speed: ReturnType<typeof useSpeedWatch>,
) {
  const facts = useMemo(() => {
    if (!installed) return {};
    const { device, choice } = installed;
    return fitFacts(device, slowdown(device), choice, speed.measured);
  }, [installed, speed.measured]);
  const latest = useRef(facts); // the running session reports the newest measurement too
  latest.current = facts;
  const { onWindow } = speed;
  return useCallback(
    (hooks: TranscriberHooks) => {
      hooks.onFacts?.(latest.current);
      if (!use || !service) return undefined;
      return service.createTranscriber(use, {
        ...hooks,
        onFacts: (more) => hooks.onFacts?.({ ...more, ...latest.current }),
        onWindow: (ms, samples) => {
          onWindow(use, ms, samples);
          hooks.onFacts?.(latest.current);
        },
      });
    },
    [use, service, onWindow],
  );
}

/** For diagnostics only (the report is in English). */
function crashLine(service: AsrService | null): string | undefined {
  const previous = service?.previousCrash();
  return previous && `${previous.stage} (${previous.model ?? "model unknown"})`;
}

interface EditDeps {
  service: AsrService | null;
  language: string;
  refresh: (service: AsrService) => Promise<void>;
  downloading: { current: AbortController | null };
  forget: (model: AsrModelId) => void;
  setTransfer: (state: null) => void;
}

/** Changes the user makes to the device history: delete, try a crashed model again, own choice. */
function useHistoryEdits({
  service,
  language,
  refresh,
  downloading,
  forget,
  setTransfer,
}: EditDeps) {
  const after = useCallback(
    async (change: (s: AsrService) => Promise<unknown>) => {
      if (!service || downloading.current) return; // never under a running download
      await change(service).catch(() => undefined);
      await refresh(service).catch(() => undefined);
    },
    [service, refresh, downloading],
  );
  const manual = useCallback(
    async (s: AsrService, choice: ManualChoice | undefined, clearCrashOf?: AsrModelId) => {
      const history = await s.history();
      if (clearCrashOf) history.clearCrash(clearCrashOf);
      if (choice && choice !== "none") forget(choice);
      history.setManual(language, choice);
    },
    [language, forget],
  );
  return {
    remove: useCallback(
      (id: AsrModelId) =>
        after(async (s) => {
          await s.remove(id);
          setTransfer(null); // an old download error no longer applies
        }),
      [after, setTransfer],
    ),
    /** "Try again": forget the crash and use this model by the user's choice. */
    retry: useCallback((id: AsrModelId) => after((s) => manual(s, id, id)), [after, manual]),
    /** The user's own choice for films in this language; `undefined`: the app's choice again. */
    choose: useCallback(
      (choice: ManualChoice | undefined) => after((s) => manual(s, choice)),
      [after, manual],
    ),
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

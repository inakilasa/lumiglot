import type { Cue } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { currentLinkService } from "../link/link-runtime";
import { SearchView } from "../search/SearchView";
import { AsrModelPanel } from "./AsrModelPanel";
import { CrashNote } from "./CrashNote";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { loadMicPrefs, type MicPrefs, saveMicPrefs } from "./prefs";
import { useListening } from "./useListening";

interface Props {
  cues: readonly Cue[];
  language: string;
  onClock: (mediaMs: number, running: boolean) => void;
  /** Film time on the player's clock right now, and whether it runs. */
  clockNow: () => { timeMs: number; running: boolean };
  /** Bumped on every manual sync (line, jump, nudge, play/pause): it wins over a search. */
  manualSyncs: number;
  /** The diagnostics view opened/closed (focus view keeps the controls shown meanwhile). */
  onDiagnosticsOpen?: (open: boolean) => void;
  /** The subtitles are held (searching or waiting for a new lock): linked screens hold too. */
  onHold?: (held: boolean) => void;
  /** Where the search view takes the subtitles' place (the player's stage). */
  searchSlot?: HTMLElement | null;
  /** Blind listening: the search view shows no subtitle text. */
  textless?: boolean;
  t: Translate;
}

const linkLines = () => currentLinkService()?.factsLines() ?? [];

/** Listen to the TV to find and follow the film position. Manual sync below stays available. */
export function ListenPanel(props: Props) {
  const { cues, language, onClock, onDiagnosticsOpen, t } = props;
  const [prefs, setPrefs] = useState<MicPrefs>(loadMicPrefs);
  const [reading, setReading] = useState(false);
  const asr = useAsrModel(language);
  const listening = useListening({
    cues,
    language,
    batterySaver: prefs.batterySaver,
    createTranscriber: asr.createTranscriber,
    asrCrash: asr.previousCrash,
    onClock,
    clockNow: props.clockNow,
    hasModel: asr.state.phase === "ready",
  });
  const { phase, note, asrFailed, diagnostics, start, stop, canIdentify } = listening;
  useManualSyncs(props.manualSyncs, listening.manualSync);
  const { onHold } = props;
  const holding = listening.searchVisible;
  useEffect(() => {
    onHold?.(holding);
    return () => onHold?.(false);
  }, [holding, onHold]);
  const identify = canIdentify && (
    <button type="button" className="primary identify-again" onClick={listening.identifyAgain}>
      {t("listen.identifyAgain")}
    </button>
  );
  const change = (next: MicPrefs) => {
    setPrefs(next);
    saveMicPrefs(next);
  };
  const accept = () => {
    change({ ...prefs, noticeAccepted: true });
    setReading(false);
    start();
  };
  const begin = () => (prefs.noticeAccepted ? start() : setReading(true));
  // Before the first search the picked model is offered above Start (never automatic).
  const offer = phase === "idle" && !reading && asr.state.phase === "absent" && !!asr.offer;
  const modelPanel = <AsrModelPanel model={asr} busy={phase !== "idle"} t={t} />;

  return (
    <section className="listen" aria-labelledby="listen-title">
      <h3 id="listen-title">{t("listen.title")}</h3>
      <CrashNote model={asr} busy={phase !== "idle"} t={t} />
      {phase !== "idle" ? (
        <>
          <p className="listening-indicator" role="status">
            <span className="listening-dot" aria-hidden="true" />
            {t(`listen.phase.${phase}`)}
          </p>
          <p className="hint">{t("listen.onDevice")}</p>
          {identify}
          <button type="button" className={canIdentify ? undefined : "primary"} onClick={stop}>
            {t("listen.stop")}
          </button>
        </>
      ) : reading ? (
        <fieldset className="listen-notice">
          <legend>{t("listen.notice.title")}</legend>
          <p>{t("listen.notice.body")}</p>
          <div className="actions">
            <button type="button" onClick={() => setReading(false)}>
              {t("listen.notice.cancel")}
            </button>
            <button type="button" className="primary" onClick={accept}>
              {t("listen.notice.accept")}
            </button>
          </div>
        </fieldset>
      ) : (
        <>
          <p className="hint">{t("listen.help")}</p>
          {offer && (
            <>
              <p className="listen-note">{t("listen.noModelOffer")}</p>
              {modelPanel}
            </>
          )}
          {identify}
          <button type="button" className={canIdentify ? undefined : "primary"} onClick={begin}>
            {t("listen.start")}
          </button>
        </>
      )}
      {asrFailed && phase !== "idle" && (
        <p className="listen-note" role="alert">
          {t("listen.note.asr-failed")}
        </p>
      )}
      {note && (
        <p className="listen-note" role="alert">
          {t(`listen.note.${note}`)}
        </p>
      )}
      <label className="listen-saver">
        <input
          type="checkbox"
          checked={prefs.batterySaver}
          disabled={phase !== "idle"}
          onChange={(e) => change({ ...prefs, batterySaver: e.target.checked })}
        />
        {t("listen.saver")}
      </label>
      <p className="hint">{t("listen.saverHint")}</p>
      {!offer && modelPanel}
      {props.searchSlot &&
        listening.searchVisible &&
        createPortal(
          <SearchView
            state={listening.search}
            cues={cues}
            lang={language}
            textless={props.textless ?? false}
            onRetry={canIdentify ? listening.identifyAgain : start}
            t={t}
          />,
          props.searchSlot,
        )}
      <DiagnosticsPanel
        diagnostics={diagnostics}
        t={t}
        extraLines={linkLines}
        {...(onDiagnosticsOpen ? { onOpenChange: onDiagnosticsOpen } : {})}
      />
    </section>
  );
}

/** Calls `onManual` whenever `count` changes after the first render. */
function useManualSyncs(count: number, onManual: () => void) {
  const seen = useRef(count);
  const handler = useRef(onManual);
  handler.current = onManual;
  useEffect(() => {
    if (seen.current === count) return;
    seen.current = count;
    handler.current();
  }, [count]);
}

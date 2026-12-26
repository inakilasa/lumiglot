import type { Cue } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAsrModel } from "../asr/useAsrModel";
import type { MessageKey, Translate } from "../i18n/i18n";
import { currentLinkService } from "../link/link-runtime";
import { SearchView } from "../search/SearchView";
import { useUiMode } from "../ui-mode/UiModeContext";
import { AsrModelPanel } from "./AsrModelPanel";
import { BatterySaver } from "./BatterySaver";
import { CrashNote } from "./CrashNote";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { ListenNotice } from "./ListenNotice";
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
  /** The heading, when the panel is one of several ways (the player's «Sync»). */
  title?: MessageKey;
  /** The subtitles are held (searching or waiting for a new lock): linked screens hold too. */
  onHold?: (held: boolean) => void;
  /** Where the search view takes the subtitles' place (the player's stage). */
  searchSlot?: HTMLElement | null;
  /** Blind listening: the search view shows no subtitle text. */
  textless?: boolean;
  /** The listening phase, for the player's status line (the panel itself may be folded away). */
  onPhase?: (phase: string) => void;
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
  const { show } = useUiMode();
  useManualSyncs(props.manualSyncs, listening.manualSync);
  const { onPhase } = props;
  useEffect(() => onPhase?.(phase), [phase, onPhase]);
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
  const models = show("speechModels", asr.state.phase !== "absent");
  const offer =
    models && phase === "idle" && !reading && asr.state.phase === "absent" && !!asr.offer;
  const modelPanel = models && <AsrModelPanel model={asr} busy={phase !== "idle"} t={t} />;

  return (
    <section className="listen" aria-labelledby="listen-title">
      <h4 id="listen-title">{t(props.title ?? "listen.title")}</h4>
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
        <ListenNotice onCancel={() => setReading(false)} onAccept={accept} t={t} />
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
      {show("batterySaver", prefs.batterySaver) && (
        <BatterySaver
          on={prefs.batterySaver}
          disabled={phase !== "idle"}
          onChange={(on) => change({ ...prefs, batterySaver: on })}
          t={t}
        />
      )}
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
      {show("syncDiagnostics") && (
        <DiagnosticsPanel
          diagnostics={diagnostics}
          t={t}
          extraLines={linkLines}
          {...(onDiagnosticsOpen ? { onOpenChange: onDiagnosticsOpen } : {})}
        />
      )}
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

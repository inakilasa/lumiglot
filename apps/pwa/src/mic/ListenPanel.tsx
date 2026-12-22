import type { Cue } from "@lumiglot/core";
import { useState } from "react";
import { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { AsrModelPanel } from "./AsrModelPanel";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { loadMicPrefs, type MicPrefs, saveMicPrefs } from "./prefs";
import { useListening } from "./useListening";

interface Props {
  cues: readonly Cue[];
  language: string;
  onClock: (mediaMs: number, running: boolean) => void;
  /** The diagnostics view opened/closed (focus view keeps the controls shown meanwhile). */
  onDiagnosticsOpen?: (open: boolean) => void;
  t: Translate;
}

/** Listen to the TV to find and follow the film position. Manual sync below stays available. */
export function ListenPanel({ cues, language, onClock, onDiagnosticsOpen, t }: Props) {
  const [prefs, setPrefs] = useState<MicPrefs>(loadMicPrefs);
  const [reading, setReading] = useState(false);
  const asr = useAsrModel();
  const { phase, note, asrFailed, diagnostics, start, stop } = useListening({
    cues,
    language,
    batterySaver: prefs.batterySaver,
    createTranscriber: asr.createTranscriber,
    onClock,
  });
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

  return (
    <section className="listen" aria-labelledby="listen-title">
      <h3 id="listen-title">{t("listen.title")}</h3>
      {phase !== "idle" ? (
        <>
          <p className="listening-indicator" role="status">
            <span className="listening-dot" aria-hidden="true" />
            {t(`listen.phase.${phase}`)}
          </p>
          <p className="hint">{t("listen.onDevice")}</p>
          <button type="button" className="primary" onClick={stop}>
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
          <button type="button" className="primary" onClick={begin}>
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
      <AsrModelPanel model={asr} busy={phase !== "idle"} t={t} />
      <DiagnosticsPanel
        diagnostics={diagnostics}
        t={t}
        {...(onDiagnosticsOpen ? { onOpenChange: onDiagnosticsOpen } : {})}
      />
    </section>
  );
}

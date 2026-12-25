import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { ShadowResult } from "./ShadowResult";
import type { CreateTranscriber } from "./useLineCompare";
import { useShadowLine } from "./useShadowLine";

interface Props {
  line: string;
  lang: string;
  createTranscriber: CreateTranscriber;
  canCompare: boolean;
  beforeRecord: () => void;
  t: Translate;
}

/**
 * Record, listen to yourself, compare (keyed by the line: a new line starts empty). One button
 * records and stops, so keyboard focus stays on it; the live region below is always there.
 */
export function ShadowLine({ t, ...options }: Props) {
  const s = useShadowLine(options);
  const notice = s.note === "limit" || s.note === "silent" || s.note === "hidden";
  return (
    <div className="shadow-line">
      {s.recording && (
        <p className="listening-indicator">
          <span className="listening-dot" aria-hidden="true" />
          {fill(t("shadow.recording"), { s: String(s.seconds) })}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className={s.hasTake && !s.recording ? undefined : "primary"}
          onClick={s.recording ? s.stop : s.record}
        >
          {t(s.recording ? "shadow.stop" : s.hasTake ? "shadow.recordAgain" : "shadow.record")}
        </button>
        {s.hasTake && !s.recording && (
          <button type="button" onClick={s.playing ? s.stopPlaying : s.play}>
            {t(s.playing ? "shadow.playStop" : "shadow.play")}
          </button>
        )}
        {s.hasTake && s.failed && !s.busy && (
          <button type="button" onClick={s.compare}>
            {t("shadow.compare")}
          </button>
        )}
      </div>
      {s.note && (
        <p className="listen-note" role={notice ? "status" : "alert"}>
          {t(`shadow.note.${s.note}`)}
        </p>
      )}
      {s.failed && (
        <p className="listen-note" role="alert">
          {t("shadow.note.failed")}
        </p>
      )}
      <div role="status">
        {s.recording && <p className="visually-hidden">{t("shadow.recordingStarted")}</p>}
        {s.busy && <p className="hint">{t("shadow.comparing")}</p>}
        {s.take && <ShadowResult take={s.take} lang={options.lang} t={t} />}
      </div>
    </div>
  );
}

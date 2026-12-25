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
  t: Translate;
}

/** Record, listen to yourself, compare (keyed by the line: a new line starts empty). */
export function ShadowLine({ line, lang, createTranscriber, canCompare, t }: Props) {
  const s = useShadowLine({ line, lang, createTranscriber, canCompare });
  return (
    <div className="shadow-line">
      {s.recording ? (
        <>
          <p className="listening-indicator" role="status">
            <span className="listening-dot" aria-hidden="true" />
            {fill(t("shadow.recording"), { s: String(s.seconds) })}
          </p>
          <button type="button" className="primary" onClick={s.stop}>
            {t("shadow.stop")}
          </button>
        </>
      ) : (
        <div className="actions">
          <button type="button" className={s.hasTake ? undefined : "primary"} onClick={s.record}>
            {t(s.hasTake ? "shadow.recordAgain" : "shadow.record")}
          </button>
          {s.hasTake && (
            <button type="button" onClick={s.playing ? s.stopPlaying : s.play}>
              {t(s.playing ? "shadow.playStop" : "shadow.play")}
            </button>
          )}
          {s.hasTake && canCompare && s.failed && !s.busy && (
            <button type="button" onClick={s.compare}>
              {t("shadow.compare")}
            </button>
          )}
        </div>
      )}
      {s.note && (
        <p className="listen-note" role="alert">
          {t(`shadow.note.${s.note}`)}
        </p>
      )}
      {s.failed && (
        <p className="listen-note" role="alert">
          {t("shadow.note.failed")}
        </p>
      )}
      {s.busy && (
        <p className="hint" role="status">
          {t("shadow.comparing")}
        </p>
      )}
      {s.take && <ShadowResult take={s.take} lang={lang} t={t} />}
    </div>
  );
}

import { formatClock } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import type { TvFile } from "./make-file";

interface Props {
  file: TvFile;
  onSave: () => void;
  t: Translate;
}

/** A few cues of the file as text, and the way to save it. */
export function TvPreview({ file, onSave, t }: Props) {
  return (
    <section aria-label={t("tv.preview")} className="tv-preview">
      <p>{file.count === 0 ? t("tv.empty") : `${t("tv.count")} ${file.count} · ${file.name}`}</p>
      <ol>
        {file.preview.map((cue, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static list of a few cues, never reordered
          <li key={index}>
            <time>{formatClock(cue.startMs)}</time>
            <span className="tv-cue-text">{cue.text}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="primary" disabled={file.count === 0} onClick={onSave}>
        {t("tv.save")}
      </button>
      <p className="hint">{t("tv.howto")}</p>
    </section>
  );
}

import { type ModeNotice, SUBTITLE_MODES, type SubtitleMode } from "@lumiglot/nlp";
import type { Translate } from "../i18n/i18n";

interface Props {
  mode: SubtitleMode;
  onChange: (mode: SubtitleMode) => void;
  /** What the chosen mode lacks; the original line is shown anyway. */
  notice: ModeNotice;
  /** Tries the offline dictionary again after it failed to load. */
  onRetry: () => void;
  t: Translate;
}

/** Original / + my language / + hard words: three segments, still radios for keyboard and screen readers. */
export function ModePicker({ mode, onChange, notice, onRetry, t }: Props) {
  return (
    <fieldset className="mode-picker">
      <legend className="visually-hidden">{t("mode.title")}</legend>
      <div className="segments">
        {SUBTITLE_MODES.map((option) => (
          <label key={option}>
            <input
              type="radio"
              name="subtitle-mode"
              value={option}
              checked={mode === option}
              aria-describedby={`mode-${option}-hint`}
              onChange={() => onChange(option)}
              // Choosing the mode already shown (old settings) must still store it.
              onClick={() => onChange(option)}
            />
            <span>{t(`mode.${option}`)}</span>
            <span className="visually-hidden" id={`mode-${option}-hint`}>
              {t(`mode.${option}.hint`)}
            </span>
          </label>
        ))}
      </div>
      <p className="hint mode-notice" role="status">
        {notice !== null && t(`mode.notice.${notice}`)}{" "}
        {notice === "dictionaryFailed" && (
          <button type="button" onClick={onRetry}>
            {t("mode.retry")}
          </button>
        )}
      </p>
    </fieldset>
  );
}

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

/** The colours each mode adds, in the broadcast code: white original, cyan my language, yellow hard words. */
const SWATCHES: Record<SubtitleMode, readonly ("ink" | "cyan" | "yellow")[]> = {
  original: ["ink"],
  native: ["ink", "cyan"],
  hardWords: ["ink", "yellow"],
};

/** Original / + my language / + hard words: three segments, still radios for keyboard and screen readers. */
export function ModePicker({ mode, onChange, notice, onRetry, t }: Props) {
  return (
    <fieldset className="mode-picker">
      <legend>{t("mode.title")}</legend>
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
            <span className="swatch" aria-hidden="true">
              {SWATCHES[option].map((colour) => (
                <i key={colour} className={colour} />
              ))}
            </span>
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

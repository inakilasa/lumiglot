import type { Profile } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";

type Display = Profile["display"];

export const FONT_SCALE = { min: 0.75, max: 2, step: 0.25 } as const;

/** Defaults for settings older profiles do not have yet. */
export type DisplaySettings = Display & { highlight: boolean; previousLine: boolean };

export function displayWithDefaults(display: Display): DisplaySettings {
  return {
    ...display,
    // Backups may hold any value the schema allows; show and apply what the slider offers.
    fontScale: Math.min(FONT_SCALE.max, Math.max(FONT_SCALE.min, display.fontScale)),
    highlight: display.highlight ?? true,
    previousLine: display.previousLine ?? true,
  };
}

interface Props {
  display: Display;
  /** Whether word highlighting is available for this track's language. */
  canHighlight: boolean;
  onChange: (display: Display) => void;
  t: Translate;
}

/** Subtitle size, highlighting and previous line; saved in the learner profile. */
export function DisplayPrefs({ display, canHighlight, onChange, t }: Props) {
  const prefs = displayWithDefaults(display);
  const set = (patch: Partial<Display>) => onChange({ ...prefs, ...patch });
  const percent = `${Math.round(prefs.fontScale * 100)}%`;
  return (
    <details className="display-prefs">
      <summary>{t("display.title")}</summary>
      <label>
        {t("display.size")}{" "}
        <input
          type="range"
          min={FONT_SCALE.min}
          max={FONT_SCALE.max}
          step={FONT_SCALE.step}
          value={prefs.fontScale}
          aria-valuetext={percent}
          onChange={(event) => set({ fontScale: Number(event.target.value) })}
        />
      </label>{" "}
      <output aria-hidden="true">{percent}</output>
      {canHighlight && (
        <label className="check">
          <input
            type="checkbox"
            checked={prefs.highlight}
            onChange={(event) => set({ highlight: event.target.checked })}
          />{" "}
          {t("display.highlight")}
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={prefs.previousLine}
          onChange={(event) => set({ previousLine: event.target.checked })}
        />{" "}
        {t("display.previousLine")}
      </label>
    </details>
  );
}

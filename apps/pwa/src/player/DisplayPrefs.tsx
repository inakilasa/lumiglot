import type { Profile } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";

type Display = Profile["display"];

export const NATIVE_MODES = ["auto", "always", "blur", "hidden", "off"] as const;
export type NativeMode = (typeof NATIVE_MODES)[number];

export const FONT_SCALE = { min: 0.75, max: 2, step: 0.25 } as const;

/** Defaults for settings older profiles do not have yet. */
export type DisplaySettings = Display & {
  highlight: boolean;
  previousLine: boolean;
  focus: boolean;
  nativeMode: NativeMode;
};

export function displayWithDefaults(display: Display): DisplaySettings {
  return {
    ...display,
    // Backups may hold any value the schema allows; show and apply what the slider offers.
    fontScale: Math.min(FONT_SCALE.max, Math.max(FONT_SCALE.min, display.fontScale)),
    highlight: display.highlight ?? true,
    previousLine: display.previousLine ?? true,
    focus: display.focus ?? true,
    nativeMode: display.nativeMode ?? "auto",
  };
}

interface Props {
  display: Display;
  /** Whether word highlighting is available for this track's language. */
  canHighlight: boolean;
  /** Whether this track has a native-language line to show. */
  hasNative?: boolean;
  onChange: (display: Display) => void;
  t: Translate;
}

/** Subtitle size, highlighting and previous line; saved in the learner profile. */
export function DisplayPrefs({ display, canHighlight, hasNative = false, onChange, t }: Props) {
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
      <label className="check">
        <input
          type="checkbox"
          checked={prefs.focus}
          onChange={(event) => set({ focus: event.target.checked })}
        />{" "}
        {t("display.focus")}
      </label>
      {hasNative && (
        <label>
          {t("display.nativeMode")}{" "}
          <select
            aria-describedby={prefs.nativeMode === "auto" ? "native-auto-why" : undefined}
            value={prefs.nativeMode}
            onChange={(event) => set({ nativeMode: event.target.value as NativeMode })}
          >
            {NATIVE_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`display.native.${mode}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {hasNative && prefs.nativeMode === "auto" && (
        <p className="hint" id="native-auto-why">
          {t("display.native.autoWhy")}
        </p>
      )}
    </details>
  );
}

import type { Profile } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { displayWithDefaults, FONT_SCALE } from "./DisplayPrefs";

type Display = Profile["display"];

/** Text size of the subtitles, in steps of 25 %, kept in the profile. */
export function SizeControls({
  display,
  onChange,
  t,
}: {
  display: Display;
  onChange: (display: Display) => void;
  t: Translate;
}) {
  const prefs = displayWithDefaults(display);
  const set = (scale: number) =>
    onChange({ ...prefs, fontScale: Math.min(FONT_SCALE.max, Math.max(FONT_SCALE.min, scale)) });
  const percent = `${Math.round(prefs.fontScale * 100)}%`;
  return (
    <div className="size-steps">
      <button
        type="button"
        disabled={prefs.fontScale <= FONT_SCALE.min}
        onClick={() => set(prefs.fontScale - FONT_SCALE.step)}
      >
        {t("display.smaller")}
      </button>
      <label>
        <span className="visually-hidden">{t("display.size")}</span>
        <input
          type="range"
          min={FONT_SCALE.min}
          max={FONT_SCALE.max}
          step={FONT_SCALE.step}
          value={prefs.fontScale}
          aria-valuetext={percent}
          onChange={(event) => set(Number(event.target.value))}
        />
      </label>
      <button
        type="button"
        disabled={prefs.fontScale >= FONT_SCALE.max}
        onClick={() => set(prefs.fontScale + FONT_SCALE.step)}
      >
        {t("display.bigger")}
      </button>
      <output aria-live="polite">{percent}</output>
    </div>
  );
}

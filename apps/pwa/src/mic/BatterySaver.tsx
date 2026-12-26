import type { Translate } from "../i18n/i18n";

/** Check the position every 90 s instead of 30 s (advanced, or shown while on). */
export function BatterySaver({
  on,
  disabled,
  onChange,
  t,
}: {
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  t: Translate;
}) {
  return (
    <>
      <label className="listen-saver">
        <input
          type="checkbox"
          checked={on}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        {t("listen.saver")}
      </label>
      <p className="hint">{t("listen.saverHint")}</p>
    </>
  );
}

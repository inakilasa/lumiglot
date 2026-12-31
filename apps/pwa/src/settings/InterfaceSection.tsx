import type { Locale, Translate } from "../i18n/i18n";
import { LanguageSwitcher } from "../LanguageSwitcher";
import type { UiMode } from "../ui-mode/features";

/** Settings → Interface: simple or advanced mode, and the interface language. */
export function InterfaceSection({
  mode,
  onMode,
  locale,
  onLocale,
  t,
}: {
  mode: UiMode;
  onMode: (mode: UiMode) => void;
  locale: Locale;
  onLocale: (locale: Locale) => void;
  t: Translate;
}) {
  return (
    <section className="section" aria-labelledby="settings-interface">
      <h3 id="settings-interface">{t("settings.interface")}</h3>
      <div className="mode-switch">
        <label className="check">
          <input
            type="checkbox"
            checked={mode === "advanced"}
            aria-describedby="mode-switch-help"
            onChange={(event) => onMode(event.target.checked ? "advanced" : "simple")}
          />
          {t("settings.advancedMode")}
        </label>
        <p className="hint" id="mode-switch-help">
          {t(mode === "advanced" ? "settings.advancedOn" : "settings.advancedOff")}
        </p>
      </div>
      <LanguageSwitcher locale={locale} onChange={onLocale} t={t} />
    </section>
  );
}

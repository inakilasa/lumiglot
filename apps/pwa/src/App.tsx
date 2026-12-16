import { useState } from "react";
import { useI18n } from "./i18n/useI18n";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { SettingsScreen } from "./settings/SettingsScreen";
import { WatchScreen } from "./watch/WatchScreen";

type Screen = "home" | "watch" | "settings";

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [screen, setScreen] = useState<Screen>("home");
  return (
    <main className="shell">
      <nav className="top-nav" aria-label={t("nav.label")}>
        {(["home", "watch", "settings"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-current={screen === option ? "page" : undefined}
            onClick={() => setScreen(option)}
          >
            {t(`nav.${option}`)}
          </button>
        ))}
      </nav>
      <h1>{t("app.title")}</h1>
      {screen === "home" ? (
        <>
          <p className="tagline">{t("app.tagline")}</p>
          <p className="status">{t("app.status")}</p>
        </>
      ) : screen === "watch" ? (
        <WatchScreen locale={locale} t={t} />
      ) : (
        <SettingsScreen t={t} />
      )}
      <LanguageSwitcher locale={locale} onChange={setLocale} t={t} />
    </main>
  );
}

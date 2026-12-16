import type { StoredTrack } from "@lumiglot/core";
import { useState } from "react";
import { useProfile } from "./data/profile";
import { useI18n } from "./i18n/useI18n";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { PlayerScreen } from "./player/PlayerScreen";
import { useClock } from "./player/useClock";
import { SettingsScreen } from "./settings/SettingsScreen";
import { WatchScreen } from "./watch/WatchScreen";

type Screen = "home" | "watch" | "player" | "settings";

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [screen, setScreen] = useState<Screen>("home");
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const clock = useClock(track?.id ?? null);
  const { profile, update } = useProfile(locale);
  const screens: Screen[] = track
    ? ["home", "watch", "player", "settings"]
    : ["home", "watch", "settings"];
  const openPlayer = (chosen: StoredTrack) => {
    setTrack(chosen);
    setScreen("player");
  };
  return (
    <main className="shell">
      <nav className="top-nav" aria-label={t("nav.label")}>
        {screens.map((option) => (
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
        <WatchScreen locale={locale} t={t} onOpenPlayer={openPlayer} />
      ) : screen === "player" && track ? (
        <PlayerScreen
          track={track}
          clock={clock}
          level={profile.cefr}
          onLevel={(cefr) => update({ cefr })}
          t={t}
        />
      ) : (
        <SettingsScreen t={t} />
      )}
      <LanguageSwitcher locale={locale} onChange={setLocale} t={t} />
    </main>
  );
}

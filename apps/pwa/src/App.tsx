import type { StoredTrack } from "@lumiglot/core";
import { useState } from "react";
import { useProfile } from "./data/profile";
import { useI18n } from "./i18n/useI18n";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { PlacementScreen } from "./placement/PlacementScreen";
import { PlayerScreen } from "./player/PlayerScreen";
import { useClock } from "./player/useClock";
import { ReviewScreen } from "./review/ReviewScreen";
import { SavedScreen } from "./saved/SavedScreen";
import { SettingsScreen } from "./settings/SettingsScreen";
import { WatchScreen } from "./watch/WatchScreen";

type Screen = "home" | "watch" | "player" | "saved" | "review" | "placement" | "settings";

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [screen, setScreen] = useState<Screen>("home");
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const clock = useClock(track?.id ?? null);
  const { profile, update } = useProfile(locale);
  const screens: Screen[] = track
    ? ["home", "watch", "player", "saved", "review", "placement", "settings"]
    : ["home", "watch", "saved", "review", "placement", "settings"];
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
      <h1 className="app-title">{t("app.title")}</h1>
      {screen === "home" ? (
        <>
          <p className="tagline">{t("app.tagline")}</p>
          <p className="status">{t("app.status")}</p>
        </>
      ) : screen === "watch" ? (
        <WatchScreen
          locale={locale}
          nativeLang={profile.nativeLang}
          t={t}
          onOpenPlayer={openPlayer}
        />
      ) : screen === "player" && track ? (
        <PlayerScreen track={track} clock={clock} profile={profile} onProfile={update} t={t} />
      ) : screen === "saved" ? (
        <SavedScreen t={t} />
      ) : screen === "review" ? (
        <ReviewScreen t={t} />
      ) : screen === "placement" ? (
        <PlacementScreen profile={profile} onProfile={update} t={t} />
      ) : (
        <SettingsScreen t={t} />
      )}
      <LanguageSwitcher locale={locale} onChange={setLocale} t={t} />
    </main>
  );
}

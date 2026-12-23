import type { StoredTrack } from "@lumiglot/core";
import { lazy, Suspense, useEffect, useState } from "react";
import { useProfile } from "./data/profile";
import { useI18n } from "./i18n/useI18n";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { FilmBanner } from "./link/FilmBanner";
import { hasPendingPairFragment, subscribePairFragment } from "./link/pair-fragment";
import { useLinkService } from "./link/useLinkService";
import { useLinkSource } from "./link/useLinkSource";
import { PlacementScreen } from "./placement/PlacementScreen";
import { PlayerScreen } from "./player/PlayerScreen";
import { useClock } from "./player/useClock";
import { ReviewScreen } from "./review/ReviewScreen";
import { SavedScreen } from "./saved/SavedScreen";
import { SettingsScreen } from "./settings/SettingsScreen";
import { WatchScreen } from "./watch/WatchScreen";

type Screen =
  | "home"
  | "watch"
  | "player"
  | "saved"
  | "review"
  | "placement"
  | "settings"
  | "devices"
  | "screen";

// Linked devices (M7c-T4) are optional: their code loads only when the screen opens.
const LinkedDevicesScreen = lazy(() => import("./link/LinkedDevicesScreen"));
const ScreenModeScreen = lazy(() => import("./link/ScreenModeScreen"));
/** Opened with a pairing link: start on the linked-devices screen. */
const firstScreen = (): Screen => (hasPendingPairFragment() ? "devices" : "home");

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [screen, setScreen] = useState<Screen>(firstScreen);
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const clock = useClock(track?.id ?? null);
  // The subtitles are held while the phone looks for the film again; linked screens hold too.
  const [held, setHeld] = useState(false);
  // A subtitle screen never claims the film, even if a film was opened on it earlier.
  const { cuesRefused } = useLinkSource(
    useLinkService(),
    screen === "screen" ? null : track,
    clock,
    held,
  );
  useEffect(() => subscribePairFragment(() => setScreen("devices")), []);
  const { profile, update } = useProfile(locale);
  const screens: Exclude<Screen, "devices" | "screen">[] = track
    ? ["home", "watch", "player", "saved", "review", "placement", "settings"]
    : ["home", "watch", "saved", "review", "placement", "settings"];
  const openPlayer = (chosen: StoredTrack) => {
    setTrack(chosen);
    setScreen("player");
  };
  return (
    <main className={screen === "screen" ? "shell screen-first" : "shell"}>
      <nav className="top-nav" aria-label={t("nav.label")}>
        {screens.map((option) => (
          <button
            key={option}
            type="button"
            aria-current={
              screen === option || (screen === "devices" && option === "settings")
                ? "page"
                : undefined
            }
            onClick={() => setScreen(option)}
          >
            {t(`nav.${option}`)}
          </button>
        ))}
      </nav>
      <h1 className="app-title">{t("app.title")}</h1>
      {screen !== "screen" && screen !== "devices" && (
        <FilmBanner t={t} onOpen={() => setScreen("screen")} />
      )}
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
        <PlayerScreen
          track={track}
          clock={clock}
          profile={profile}
          onProfile={update}
          onHold={setHeld}
          held={held}
          cuesRefused={cuesRefused}
          t={t}
        />
      ) : screen === "saved" ? (
        <SavedScreen t={t} />
      ) : screen === "review" ? (
        <ReviewScreen t={t} />
      ) : screen === "placement" ? (
        <PlacementScreen profile={profile} onProfile={update} t={t} />
      ) : screen === "devices" ? (
        <Suspense fallback={<p role="status">{t("link.loading")}</p>}>
          <LinkedDevicesScreen
            locale={locale}
            t={t}
            onBack={() => setScreen("settings")}
            onOpenScreen={() => setScreen("screen")}
          />
        </Suspense>
      ) : screen === "screen" ? (
        <Suspense fallback={<p role="status">{t("link.loading")}</p>}>
          <ScreenModeScreen
            profile={profile}
            onProfile={update}
            t={t}
            onLeave={() => setScreen("devices")}
          />
        </Suspense>
      ) : (
        <SettingsScreen t={t} onOpenDevices={() => setScreen("devices")} />
      )}
      <LanguageSwitcher locale={locale} onChange={setLocale} t={t} />
    </main>
  );
}

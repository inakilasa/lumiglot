import { filmColour } from "@lumiglot/ui";
import { lazy, useEffect, useRef, useState } from "react";
import { FilmBar } from "./app/FilmBar";
import { ModeNotice } from "./app/ModeNotice";
import { OfflineLine } from "./app/OfflineLine";
import { destinationOf, fillsScreen, linkBack, type Screen } from "./app/routes";
import { TabBar } from "./app/TabBar";
import { useFilm } from "./app/useFilm";
import { useFilmColour } from "./app/useFilmColour";
import { useOnline } from "./app/useOnline";
import { useWatchRoutes } from "./app/useWatchRoutes";
import { WatchRoutes } from "./app/WatchRoutes";
import { useProfile } from "./data/profile";
import { HistoryList } from "./history/HistoryList";
import { useI18n } from "./i18n/useI18n";
import { JellyfinWatchPanel } from "./jellyfin/JellyfinWatchPanel";
import { useJellyfinWatch } from "./jellyfin/useJellyfinWatch";
import { PlacementScreen, preloadWatchFlow, SettingsScreen } from "./lazy/lazy-screens";
import { ScreenBoundary } from "./lazy/ScreenBoundary";
import { FilmBanner } from "./link/FilmBanner";
import { hasPendingPairFragment, subscribePairFragment } from "./link/pair-fragment";
import { useLinkService } from "./link/useLinkService";
import { useLinkSource } from "./link/useLinkSource";
import { useWatchStats } from "./stats/useWatchStats";
import { UiModeProvider } from "./ui-mode/UiModeContext";
import { useUiStart } from "./ui-mode/useUiStart";
import { WordsScreen } from "./words/WordsScreen";

// Linked devices (M7c-T4) and the first use are optional: their code loads only when shown.
const LinkedDevicesScreen = lazy(() => import("./link/LinkedDevicesScreen"));
const ScreenModeScreen = lazy(() => import("./link/ScreenModeScreen"));
const FirstUse = lazy(() => import("./first-use/FirstUse").then((m) => ({ default: m.FirstUse })));
/** Opened with a pairing link: start on the linked-devices screen (works in both modes). */
const firstScreen = (): Screen => (hasPendingPairFragment() ? "devices" : "watch");

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [screen, setScreen] = useState<Screen>(firstScreen);
  const beforeLink = useRef<Screen>("settings");
  if (screen !== "devices" && screen !== "screen") beforeLink.current = screen;
  const linkExit = linkBack(beforeLink.current);
  const { profile, update, stored } = useProfile(locale);
  const ui = useUiStart(profile, stored, update);
  const film = useFilm();
  const online = useOnline();
  const [newcomer, setNewcomer] = useState(false);
  const [coverShown, setCoverShown] = useState(false);
  useFilmColour(fillsScreen(screen) && film.track ? filmColour(film.track.title) : null);
  const linkService = useLinkService();
  useEffect(() => subscribePairFragment(() => setScreen("devices")), []);
  // Choosing subtitles leads to the player: fetch both while the person is still choosing.
  useEffect(() => {
    if (screen === "find" || screen === "file") preloadWatchFlow();
  }, [screen]);
  const routes = useWatchRoutes(film, setScreen);
  const jellyfin = useJellyfinWatch({
    clock: film.clock,
    track: film.track,
    targetLang: profile.targetLang,
    t,
    onSearch: routes.startSearch,
    onPrefill: routes.prefillSearch,
  });
  // Real watch time: the clock runs, subtitles are open, not held; a linked screen never counts.
  useWatchStats(
    jellyfin.playerClock.running && film.track !== null && !film.held && screen !== "screen",
    film.track?.lang ?? null,
  );
  // A subtitle screen never claims the film, even if a film was opened on it earlier.
  const { cuesRefused } = useLinkSource(
    linkService,
    screen === "screen" ? null : film.track,
    film.clock,
    film.held,
    jellyfin.control,
  );
  const history = (
    <HistoryList
      t={t}
      locale={locale}
      visible={5}
      full
      onEmpty={setNewcomer}
      openFilm={
        film.track && {
          title: film.track.title,
          timeMs: film.clock.timeMs,
          onBack: () => setScreen("player"),
          onCover: setCoverShown,
        }
      }
      onOpen={(entry, at) => void routes.resume(entry, at)}
      onNext={routes.startSearch}
    />
  );
  const mode = ui.mode ?? "simple";
  const firstUse = ui.firstUse && screen !== "devices" && screen !== "screen";
  const showFilmBar =
    film.track !== null && !fillsScreen(screen) && screen !== "screen" && !firstUse && !coverShown;
  const shellClass =
    screen === "screen" ? "shell screen-first" : showFilmBar ? "shell has-film-bar" : "shell";
  const notices = (
    <>
      {ui.showNotice && (
        <ModeNotice t={t} onKeep={ui.dismissNotice} onSimple={() => ui.setMode("simple")} />
      )}
      <FilmBanner t={t} onOpen={() => setScreen("screen")} />
    </>
  );
  if (ui.mode === null && screen !== "devices") return <main className="shell" aria-busy="true" />;
  return (
    <UiModeProvider mode={mode}>
      <main className={shellClass}>
        <h1 className="visually-hidden">{t("app.title")}</h1>
        {/* «Search by title» says it with what to do instead. */}
        {!online && !fillsScreen(screen) && !["screen", "find"].includes(screen) && (
          <OfflineLine t={t} />
        )}
        <ScreenBoundary key={firstUse ? "first-use" : screen} t={t}>
          {firstUse ? (
            <FirstUse
              profile={profile}
              locale={locale}
              onLocale={setLocale}
              onProfile={update}
              onFinish={(patch) => {
                ui.finishFirstUse(patch);
                setScreen("watch");
              }}
              t={t}
            />
          ) : screen === "words" ? (
            <WordsScreen t={t} locale={locale} lang={profile.targetLang} />
          ) : screen === "placement" ? (
            <PlacementScreen
              profile={profile}
              lang={profile.targetLang}
              locale={locale}
              onProfile={update}
              t={t}
              onDone={{ label: "placement.back", run: () => setScreen("settings") }}
            />
          ) : screen === "devices" ? (
            <LinkedDevicesScreen
              locale={locale}
              t={t}
              backLabel={linkExit.label}
              onBack={() => setScreen(linkExit.to)}
              onOpenScreen={() => setScreen("screen")}
            />
          ) : screen === "screen" ? (
            <ScreenModeScreen
              profile={profile}
              onProfile={update}
              t={t}
              onLeave={() => setScreen("devices")}
            />
          ) : screen === "settings" ? (
            <SettingsScreen
              t={t}
              locale={locale}
              onLocale={setLocale}
              profile={profile}
              onProfile={update}
              onMode={ui.setMode}
              onOpenDevices={() => setScreen("devices")}
              onOpenTest={() => setScreen("placement")}
            />
          ) : (
            <WatchRoutes
              screen={screen}
              routes={routes}
              film={film}
              profile={profile}
              onProfile={update}
              locale={locale}
              t={t}
              history={history}
              newcomer={newcomer}
              notices={notices}
              sourcePanel={<JellyfinWatchPanel t={t} onPick={jellyfin.pick} />}
              playerClock={jellyfin.playerClock}
              sourceLine={jellyfin.line}
              cuesRefused={cuesRefused}
            />
          )}
        </ScreenBoundary>
      </main>
      {showFilmBar && film.track && (
        <FilmBar
          track={film.track}
          timeMs={film.clock.timeMs}
          onOpen={() => setScreen("player")}
          t={t}
        />
      )}
      {/* The film has the whole screen: its own way back is at the top. */}
      {!firstUse && screen !== "screen" && !fillsScreen(screen) && (
        <TabBar
          current={destinationOf(screen === "devices" ? linkExit.to : screen)}
          onGo={routes.go}
          t={t}
        />
      )}
    </UiModeProvider>
  );
}

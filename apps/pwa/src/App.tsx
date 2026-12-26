import type { HistoryEntry, StoredTrack } from "@lumiglot/core";
import { lazy, useEffect, useRef, useState } from "react";
import { useProfile } from "./data/profile";
import { offeredPosition, selectionOf } from "./history/entry";
import { HistoryList } from "./history/HistoryList";
import { loadResumable } from "./history/resume";
import { useWatchHistory } from "./history/useWatchHistory";
import { useI18n } from "./i18n/useI18n";
import { JellyfinWatchPanel } from "./jellyfin/JellyfinWatchPanel";
import { useJellyfinWatch } from "./jellyfin/useJellyfinWatch";
import { LanguageSwitcher } from "./LanguageSwitcher";
import {
  PlacementScreen,
  PlayerScreen,
  preloadWatchFlow,
  ReviewScreen,
  SavedScreen,
  SettingsScreen,
  WatchScreen,
} from "./lazy/lazy-screens";
import { ScreenBoundary } from "./lazy/ScreenBoundary";
import { FilmBanner } from "./link/FilmBanner";
import { hasPendingPairFragment, subscribePairFragment } from "./link/pair-fragment";
import { useLinkService } from "./link/useLinkService";
import { useLinkSource } from "./link/useLinkSource";
import { useClock } from "./player/useClock";
import { ProgressSection } from "./stats/ProgressSection";
import { useWatchStats } from "./stats/useWatchStats";
import { UpdateNotice } from "./update/UpdateNotice";
import type { Selection } from "./watch/flow";
import type { WatchContext } from "./watch/useSubtitleSearch";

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
  // How the open film's subtitles were chosen, so the player can offer "change subtitles" (M7d-T1).
  const [context, setContext] = useState<WatchContext | null>(null);
  const [changing, setChanging] = useState(false);
  const clock = useClock(track?.id ?? null);
  const recordOpened = useWatchHistory(clock);
  // A title from the history whose subtitles must be searched again, and where to start a resumed film.
  const [start, setStart] = useState<{ selection: Selection; lang: string; key: number } | null>(
    null,
  );
  const [startAt, setStartAt] = useState<{ trackId: string; ms: number } | null>(null);
  useEffect(() => {
    if (startAt && track?.id === startAt.trackId) {
      clock.seek(startAt.ms);
      setStartAt(null);
    }
  }, [startAt, track, clock.seek]);
  // The subtitles are held while the phone looks for the film again; linked screens hold too.
  const [held, setHeld] = useState(false);
  const linkService = useLinkService();
  // Choosing subtitles leads to the player: fetch both while the person is still choosing.
  useEffect(() => {
    if (screen === "watch") preloadWatchFlow();
  }, [screen]);
  useEffect(() => subscribePairFragment(() => setScreen("devices")), []);
  const { profile, update } = useProfile(locale);
  // A title the catalog could not match for sure (Jellyfin, ADR-0017): typed in the search box.
  const [prefill, setPrefill] = useState<{ text: string; key: number } | null>(null);
  const screens: Exclude<Screen, "devices" | "screen">[] = track
    ? ["home", "watch", "player", "saved", "review", "placement", "settings"]
    : ["home", "watch", "saved", "review", "placement", "settings"];
  // `positionMs` is a saved position being resumed; `seekTo` also covers "from the beginning" (0).
  const openPlayer = (
    chosen: StoredTrack,
    how: WatchContext,
    positionMs?: number,
    seekTo = positionMs,
  ) => {
    // Other subtitles for the film being watched: where it was stays on record.
    recordOpened(chosen, how, positionMs, changing);
    setStartAt(seekTo === undefined ? null : { trackId: chosen.id, ms: seekTo });
    setTrack(chosen);
    setContext(how);
    setChanging(false);
    setScreen("player");
  };
  // A native line can land after the player opened; same film, same clock, richer track.
  const updateTrack = (next: StoredTrack) =>
    setTrack((current) => (current && current.id === next.id ? next : current));
  const startSearch = (selection: Selection, lang: string) => {
    setStart({ selection, lang, key: Date.now() });
    setPrefill(null);
    setChanging(false);
    setScreen("watch");
  };
  const jellyfin = useJellyfinWatch({
    clock,
    track,
    targetLang: profile.targetLang,
    t,
    onSearch: startSearch,
    onPrefill: (text) => {
      setStart(null);
      setPrefill({ text, key: Date.now() });
      setChanging(false);
      setScreen("watch");
    },
  });
  // Real watch time: the clock runs, subtitles are open, not held; a linked screen never counts.
  useWatchStats(
    jellyfin.playerClock.running && track !== null && !held && screen !== "screen",
    track?.lang ?? null,
  );
  // A subtitle screen never claims the film, even if a film was opened on it earlier.
  const { cuesRefused } = useLinkSource(
    linkService,
    screen === "screen" ? null : track,
    clock,
    held,
    jellyfin.control,
  );
  // One tap on a remembered title: no network. If its track is gone, search again for the known title.
  const opening = useRef(false);
  const resumeEntry = async (entry: HistoryEntry, positionMs?: number) => {
    if (opening.current) return; // a second tap while the first is still reading the track
    opening.current = true;
    try {
      const found = await loadResumable(entry);
      // "From the beginning" only means something when a position was on offer.
      const seekTo = positionMs ?? (offeredPosition(entry) === undefined ? undefined : 0);
      if (found) openPlayer(found.track, found.context, positionMs, seekTo);
      else startSearch(selectionOf(entry), entry.lang);
    } finally {
      opening.current = false;
    }
  };
  const history = (visible: number, full: boolean, onSeeAll?: () => void) => (
    <HistoryList
      t={t}
      locale={locale}
      visible={visible}
      full={full}
      onOpen={(entry, at) => void resumeEntry(entry, at)}
      onNext={startSearch}
      {...(onSeeAll ? { onSeeAll } : {})}
    />
  );
  const changeSubtitles = () => {
    setChanging(true);
    setScreen("watch");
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
            onClick={() => {
              setChanging(false);
              setStart(null);
              setPrefill(null);
              setScreen(option);
            }}
          >
            {t(`nav.${option}`)}
          </button>
        ))}
      </nav>
      <h1 className="app-title">{t("app.title")}</h1>
      {screen !== "screen" && screen !== "devices" && (
        <FilmBanner t={t} onOpen={() => setScreen("screen")} />
      )}
      <ScreenBoundary key={screen} t={t}>
        {screen === "home" ? (
          <>
            <UpdateNotice t={t} />
            <p className="tagline">{t("app.tagline")}</p>
            <p className="status">{t("app.status")}</p>
            {history(3, false, () => setScreen("watch"))}
            <ProgressSection t={t} locale={locale} lang={profile.targetLang} />
          </>
        ) : screen === "watch" ? (
          <WatchScreen
            key={changing ? "change" : `new-${start?.key ?? 0}-${prefill?.key ?? 0}`}
            historyList={history(5, true)}
            sourcePanel={<JellyfinWatchPanel t={t} onPick={jellyfin.pick} />}
            {...(prefill ? { query: prefill.text } : {})}
            {...(start && !changing ? { start } : {})}
            locale={locale}
            profile={profile}
            t={t}
            onOpenPlayer={openPlayer}
            onTrackUpdate={updateTrack}
            {...(changing && context && track ? { resume: { context, track } } : {})}
            onBackToPlayer={() => {
              setChanging(false);
              setScreen("player");
            }}
          />
        ) : screen === "player" && track ? (
          <PlayerScreen
            track={track}
            clock={jellyfin.playerClock}
            sourceLine={jellyfin.line}
            profile={profile}
            onProfile={update}
            onHold={setHeld}
            held={held}
            cuesRefused={cuesRefused}
            subtitleName={context?.candidate?.release || track.source.ref}
            onChangeSubtitles={context ? changeSubtitles : undefined}
            t={t}
          />
        ) : screen === "saved" ? (
          <SavedScreen t={t} />
        ) : screen === "review" ? (
          <ReviewScreen t={t} />
        ) : screen === "placement" ? (
          <PlacementScreen profile={profile} onProfile={update} t={t} />
        ) : screen === "devices" ? (
          <LinkedDevicesScreen
            locale={locale}
            t={t}
            onBack={() => setScreen("settings")}
            onOpenScreen={() => setScreen("screen")}
          />
        ) : screen === "screen" ? (
          <ScreenModeScreen
            profile={profile}
            onProfile={update}
            t={t}
            onLeave={() => setScreen("devices")}
          />
        ) : (
          <SettingsScreen t={t} onOpenDevices={() => setScreen("devices")} />
        )}
      </ScreenBoundary>
      <LanguageSwitcher locale={locale} onChange={setLocale} t={t} />
    </main>
  );
}

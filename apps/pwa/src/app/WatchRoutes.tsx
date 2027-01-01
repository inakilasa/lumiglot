import type { Profile } from "@lumiglot/core";
import { type ReactNode, useState } from "react";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { PlayerScreen, PrepareScreen, QuizScreen, WatchScreen } from "../lazy/lazy-screens";
import type { PlayerClock } from "../player/useClock";
import { FileStart } from "../watch/FileStart";
import { loadSample, sampleLangFor } from "../watch/sample";
import { TaskStatus } from "../watch/TaskStatus";
import { useTask } from "../watch/useTask";
import { WatchHome } from "../watch/WatchHome";
import type { Screen } from "./routes";
import type { useFilm } from "./useFilm";
import type { useWatchRoutes } from "./useWatchRoutes";

interface Props {
  screen: Screen;
  routes: ReturnType<typeof useWatchRoutes>;
  film: ReturnType<typeof useFilm>;
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  locale: string;
  t: Translate;
  history: ReactNode;
  /** Nothing opened yet on this device: the example leads. */
  newcomer: boolean;
  notices: ReactNode;
  sourcePanel: ReactNode;
  playerClock: PlayerClock;
  sourceLine: ReactNode;
  cuesRefused: boolean;
}

/** Ver: the hub, the title search, an own file, and the player. */
export function WatchRoutes(props: Props) {
  const { screen, routes, film, profile, locale, t } = props;
  const sample = useTask();
  const [sampleTried, setSampleTried] = useState(false);
  const openSample = async () => {
    setSampleTried(true);
    const track = await sample.run(() =>
      loadSample(t("sample.title"), sampleLangFor(profile.targetLang), profile.nativeLang),
    );
    if (!track) return;
    film.open(track, null, { play: true });
    routes.setScreen("player");
  };
  if (screen === "player" && film.track)
    return (
      <PlayerScreen
        track={film.track}
        locale={locale}
        clock={props.playerClock}
        sourceLine={props.sourceLine}
        profile={profile}
        onProfile={props.onProfile}
        onHold={film.setHeld}
        held={film.held}
        cuesRefused={props.cuesRefused}
        subtitleName={film.context?.candidate?.release || film.track.source.ref}
        onChangeSubtitles={routes.changeSubtitles}
        onBack={() => routes.go("watch")}
        onPrepare={() => routes.go("prepare")}
        onQuiz={() => routes.go("quiz")}
        t={t}
      />
    );
  if (screen === "prepare" && film.track)
    return (
      <PrepareScreen
        key={film.track.id}
        track={film.track}
        profile={profile}
        onDone={() => routes.go("player")}
        t={t}
      />
    );
  if (screen === "quiz" && film.track)
    return (
      <QuizScreen key={film.track.id} track={film.track} onDone={() => routes.go("player")} t={t} />
    );
  if (screen === "file")
    return (
      <FileStart
        profile={profile}
        locale={locale}
        t={t}
        onOpen={(track) => routes.openPlayer(track, null)}
        onPrepare={(track) => routes.prepare(track, null)}
        onBack={() => routes.go("watch")}
      />
    );
  if (screen === "find") {
    const { start, prefill, pick, changing } = routes;
    const resume =
      changing && film.context && film.track ? { context: film.context, track: film.track } : null;
    return (
      <WatchScreen
        key={changing ? "change" : `new-${start?.key ?? 0}-${prefill?.key ?? 0}-${pick?.key ?? 0}`}
        {...(prefill ? { query: prefill.text } : {})}
        {...(pick && !changing ? { pick: pick.item } : {})}
        {...(start && !changing ? { start } : {})}
        locale={locale}
        profile={profile}
        t={t}
        onOpenPlayer={(track, how) => routes.openPlayer(track, how)}
        onPrepare={(track, how) => routes.prepare(track, how)}
        onTrackUpdate={film.update}
        {...(resume ? { resume } : {})}
        onBackToPlayer={() => routes.go("player")}
        onBack={() => routes.go("watch")}
      />
    );
  }
  return (
    <>
      <WatchHome
        t={t}
        locale={locale}
        history={props.history}
        newcomer={props.newcomer}
        sampleLang={sampleLangFor(profile.targetLang)}
        sourcePanel={props.sourcePanel}
        notices={props.notices}
        busy={sample.busy}
        onFile={() => routes.go("file")}
        onFind={() => routes.go("find")}
        onSearch={routes.prefillSearch}
        onTitle={routes.openTitle}
        onSample={() => void openSample()}
        onLink={() => routes.go("devices")}
      />
      {sampleTried && (
        <TaskStatus busy={sample.busy} error={sample.error} detail={sample.detail} t={t} />
      )}
    </>
  );
}

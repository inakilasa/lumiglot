import type { CatalogItem, Profile, StoredTrack } from "@lumiglot/core";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useOnline } from "../app/useOnline";
import type { Translate } from "../i18n/i18n";
import { KeySetup } from "../settings/KeySetup";
import { useKeys } from "../settings/useKeys";
import { Icon } from "../ui/Icon";
import { EpisodePicker } from "./EpisodePicker";
import { loadDetails, type Selection, selectionTitle } from "./flow";
import { needsNativeTrack } from "./needs-native";
import { ReadyStep } from "./ReadyStep";
import { defaultStudyLang, readLastLang } from "./study-lang";
import { TaskStatus } from "./TaskStatus";
import { TitleSearch } from "./TitleSearch";
import { TrackPicker } from "./TrackPicker";
import { useSubtitleSearch, type WatchContext } from "./useSubtitleSearch";
import { useTask } from "./useTask";

interface Props {
  locale: string;
  profile: Profile;
  t: Translate;
  onOpenPlayer: (track: StoredTrack, context: WatchContext) => void;
  /** Learn its words first, then the player. */
  onPrepare: (track: StoredTrack, context: WatchContext) => void;
  /** A native line was added after the player opened. */
  onTrackUpdate: (track: StoredTrack) => void;
  /** Coming back from the player to change the subtitles. */
  resume?: { context: WatchContext; track: StoredTrack };
  /** A title already known (history): skips the search and goes straight to the subtitles. */
  start?: { selection: Selection; lang: string };
  /** Open a remembered title (history list at the top). */
  historyList?: ReactNode;
  /** Another source of the title (Jellyfin, ADR-0017), shown on the search step. */
  sourcePanel?: ReactNode;
  /** Text for the title search, searched at once (a title Jellyfin named). */
  query?: string;
  onBackToPlayer?: () => void;
  /** Back to the other ways of choosing a film. */
  onBack?: () => void;
}

/** Search → title → (season/episode) → subtitles, found and chosen on their own when clearly good. */
export function WatchScreen({
  locale,
  profile,
  t,
  onOpenPlayer,
  onPrepare,
  onTrackUpdate,
  resume,
  start,
  historyList,
  sourcePanel,
  query,
  onBackToPlayer,
  onBack,
}: Props) {
  const keys = useKeys();
  const online = useOnline();
  const [details, setDetails] = useState<Selection["details"] | null>(
    resume?.context.selection.details ?? start?.selection.details ?? null,
  );
  const [selection, setSelection] = useState<Selection | null>(
    resume?.context.selection ?? start?.selection ?? null,
  );
  const { busy, error, detail, run } = useTask();
  const heading = useRef<HTMLHeadingElement>(null);
  const startLang = useRef(
    start?.lang ?? defaultStudyLang(profile.targetLang, readLastLang()),
  ).current;
  const search = useSubtitleSearch({
    selection,
    startLang,
    nativeLang: profile.nativeLang,
    wantsNative: (lang) => needsNativeTrack(profile, lang),
    ...(resume ? { resume } : {}),
    onTrackUpdate,
  });
  const { state } = search;
  const track = state.phase === "done" ? state.track : null;
  const step = track ? "ready" : selection ? "track" : details ? "episode" : "search";
  // Keyboard/screen-reader users land on the heading when the step changes (the clicked button is gone).
  useEffect(() => {
    if (step !== "search") heading.current?.focus();
  }, [step]);

  const pickTitle = async (item: CatalogItem) => {
    const loaded = await run(() => loadDetails(item));
    if (!loaded) return;
    setDetails(loaded);
    if (loaded.kind === "movie") setSelection({ details: loaded });
  };
  // If the keys cannot be read, the search stays and says what fails: a key may well be there.
  const needsTmdb = !details && keys.loaded && !keys.storageError && !keys.hasTmdb;
  const restart = () => {
    setDetails(null);
    setSelection(null);
  };
  const open = (ready: StoredTrack, then = onOpenPlayer) => {
    if (selection) then(ready, { selection, lang: ready.lang, candidate: state.chosen });
  };
  // Back from the player's "change subtitles": picking another one goes straight back to the film.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a newly chosen track matters
  useEffect(() => {
    if (resume && track) open(track);
  }, [track]);

  return (
    <section className="screen watch" aria-labelledby="watch-title">
      <h2 id="watch-title" ref={heading} tabIndex={-1}>
        {t("watch.title")}
      </h2>
      {details && (
        <p className="breadcrumb">
          {selection ? selectionTitle(selection) : details.title}{" "}
          {!resume && (
            <button type="button" onClick={restart}>
              {t("watch.change")}
            </button>
          )}
        </p>
      )}
      {step === "search" && sourcePanel}
      {step === "search" && historyList}
      {!online && (
        <p className="offline-line" role="status">
          <Icon name="offline" />
          {t("watch.offline")}
        </p>
      )}
      {needsTmdb && <KeySetup which="tmdb" keys={keys} t={t} />}
      {!details && !needsTmdb && (
        <TitleSearch
          t={t}
          disabled={busy}
          onPick={pickTitle}
          {...(query ? { initialQuery: query } : {})}
        />
      )}
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      {details && !selection && (
        <EpisodePicker
          details={details}
          t={t}
          onPick={(episode) => setSelection({ details, episode })}
        />
      )}
      {selection && !track && (
        <TrackPicker
          selection={selection}
          locale={locale}
          t={t}
          search={search}
          keySetup={keys.hasOs ? null : <KeySetup which="os" keys={keys} t={t} />}
          {...(state.track
            ? {
                onBack: {
                  label: resume ? "watch.auto.backToPlayer" : "watch.auto.keep",
                  run: resume ? (onBackToPlayer ?? search.keep) : search.keep,
                },
              }
            : {})}
        />
      )}
      {track && selection && (
        <ReadyStep
          track={track}
          selection={selection}
          search={search}
          profile={profile}
          locale={locale}
          t={t}
          onOpen={() => open(track)}
          onPrepare={() => open(track, onPrepare)}
          onTrack={onTrackUpdate}
        />
      )}
      {onBack && !resume && (
        <button type="button" className="quiet" onClick={onBack}>
          <Icon name="back" />
          {t("file.back")}
        </button>
      )}
    </section>
  );
}

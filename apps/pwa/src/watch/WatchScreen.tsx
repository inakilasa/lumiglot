import type { CatalogItem, Profile, StoredTrack } from "@lumiglot/core";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useOnline } from "../app/useOnline";
import { CatalogScreen } from "../catalog/CatalogScreen";
import { TitlePage } from "../catalog/TitlePage";
import { TitleLevel } from "../chapter/TitleLevel";
import type { Translate } from "../i18n/i18n";
import { KeySetup } from "../settings/KeySetup";
import { useKeys } from "../settings/useKeys";
import { Icon } from "../ui/Icon";
import { loadDetails, type Selection, selectionTitle } from "./flow";
import { needsNativeTrack } from "./needs-native";
import { ReadyStep } from "./ReadyStep";
import { defaultStudyLang, readLastLang } from "./study-lang";
import { TaskStatus } from "./TaskStatus";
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
  /** Another source of the title (Jellyfin, ADR-0017), shown on the search step. */
  sourcePanel?: ReactNode;
  /** Text for the title search, searched at once (a title Jellyfin named). */
  query?: string;
  /** A title picked on another screen: its page opens at once. */
  pick?: CatalogItem;
  onBackToPlayer?: () => void;
  /** Back to the other ways of choosing a film. */
  onBack?: () => void;
}

/** Catalog → title page → (season/episode) → subtitles, found and chosen on their own when clearly good. */
export function WatchScreen({
  locale,
  profile,
  t,
  onOpenPlayer,
  onPrepare,
  onTrackUpdate,
  resume,
  start,
  sourcePanel,
  query,
  pick,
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
  // The title just picked: its page opens at once with what the catalog already said about it.
  const [opening, setOpening] = useState<CatalogItem | null>(pick ?? null);
  const shown = details ?? opening;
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
  const step = track ? "ready" : selection ? "track" : shown ? "title" : "search";
  // Keyboard/screen-reader users land on the heading when the step changes (the clicked button is gone).
  useEffect(() => {
    if (step !== "search") heading.current?.focus({ preventScroll: step === "title" });
    if (step === "title") window.scrollTo(0, 0);
  }, [step]);

  // The catalog stays as it was under a title's page: same search, same place.
  const [browsing, setBrowsing] = useState(!details && !pick);
  const catalogAt = useRef(0);
  const [noCatalog, setNoCatalog] = useState(false);
  const needsKey = useCallback(() => setNoCatalog(true), []);
  const pickTitle = async (item: CatalogItem) => {
    catalogAt.current = browsing ? window.scrollY : 0;
    setOpening(item);
    const loaded = await run(() => loadDetails(item, locale));
    if (loaded) setDetails(loaded);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the title given at the start
  useEffect(() => {
    if (pick) void pickTitle(pick);
  }, []);
  useLayoutEffect(() => {
    if (!shown) window.scrollTo(0, catalogAt.current);
  }, [shown]);
  // With the learner's own key on this device the catalog always works: ask for one only without.
  const needsTmdb = !shown && noCatalog && !keys.hasTmdb;
  const restart = () => {
    void run(async () => undefined); // a title still loading is no longer wanted
    setOpening(null);
    setDetails(null);
    setSelection(null);
    setBrowsing(true);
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
      <h2
        id="watch-title"
        ref={step === "title" ? undefined : heading}
        tabIndex={-1}
        className={step === "title" ? "visually-hidden" : undefined}
      >
        {t(step === "search" || step === "title" ? "catalog.title" : "watch.title")}
      </h2>
      {selection && (
        <p className="breadcrumb">
          {selectionTitle(selection)}{" "}
          {!resume && (
            <button type="button" onClick={restart}>
              {t("watch.change")}
            </button>
          )}
        </p>
      )}
      {step === "search" && sourcePanel}
      {!online && (
        <p className="offline-line" role="status">
          <Icon name="offline" />
          {t("watch.offline")}
        </p>
      )}
      {needsTmdb && <KeySetup which="tmdb" keys={keys} t={t} />}
      {browsing && !needsTmdb && (
        <div hidden={shown !== null}>
          <CatalogScreen
            t={t}
            locale={locale}
            targetLang={profile.targetLang}
            onPick={(item) => void pickTitle(item)}
            onNeedsKey={needsKey}
            {...(query ? { initialQuery: query } : {})}
          />
        </div>
      )}
      {shown && !selection && (
        <TitlePage
          details={shown}
          status={details ? null : <TaskStatus busy={busy} error={error} detail={detail} t={t} />}
          level={
            <TitleLevel
              providerId={shown.providerId}
              catalogId={shown.id}
              profile={profile}
              t={t}
            />
          }
          locale={locale}
          t={t}
          heading={heading}
          onChoose={(episode) => setSelection({ details: shown, ...(episode ? { episode } : {}) })}
          onBack={browsing ? restart : (onBack ?? restart)}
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
      {onBack && !resume && step !== "title" && (
        <button type="button" className="quiet" onClick={onBack}>
          <Icon name="back" />
          {t("file.back")}
        </button>
      )}
    </section>
  );
}

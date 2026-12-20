import type { CatalogItem, StoredTrack } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { EpisodePicker } from "./EpisodePicker";
import { loadDetails, type Selection, selectionTitle } from "./flow";
import { NativeStep } from "./NativeStep";
import { TaskStatus } from "./TaskStatus";
import { TitleSearch } from "./TitleSearch";
import { TrackPicker } from "./TrackPicker";
import { useTask } from "./useTask";

interface Props {
  locale: string;
  nativeLang: string;
  t: Translate;
  onOpenPlayer: (track: StoredTrack) => void;
}

/** Search → title → (season/episode) → subtitle track. Each step can go back one level. */
export function WatchScreen({ locale, nativeLang, t, onOpenPlayer }: Props) {
  const [details, setDetails] = useState<Selection["details"] | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const { busy, error, detail, run } = useTask();
  const heading = useRef<HTMLHeadingElement>(null);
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
  const ready = (saved: StoredTrack) => {
    setTrack(saved);
  };
  const restart = () => {
    setDetails(null);
    setSelection(null);
    setTrack(null);
  };

  return (
    <section className="watch" aria-labelledby="watch-title">
      <h2 id="watch-title" ref={heading} tabIndex={-1}>
        {t("watch.title")}
      </h2>
      {details && (
        <p className="breadcrumb">
          {selection ? selectionTitle(selection) : details.title}{" "}
          <button type="button" onClick={restart}>
            {t("watch.change")}
          </button>
        </p>
      )}
      {!details && <TitleSearch t={t} disabled={busy} onPick={pickTitle} />}
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      {details && !selection && (
        <EpisodePicker
          details={details}
          t={t}
          onPick={(episode) => setSelection({ details, episode })}
        />
      )}
      {selection && !track && (
        <TrackPicker selection={selection} locale={locale} t={t} onReady={ready} />
      )}
      {track && (
        <div className="step">
          <p role="status" className="feedback ok">
            {t("watch.ready")} {track.cues.length} {t("watch.lines")}
          </p>
          {selection && track.lang.split("-")[0] !== nativeLang.split("-")[0] && (
            <NativeStep
              track={track}
              selection={selection}
              nativeLang={nativeLang}
              locale={locale}
              t={t}
              onChange={setTrack}
            />
          )}
          <button type="button" className="primary" onClick={() => onOpenPlayer(track)}>
            {t("watch.openPlayer")}
          </button>
        </div>
      )}
    </section>
  );
}

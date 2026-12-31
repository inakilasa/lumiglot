import type { RankedCandidate } from "@lumiglot/core";
import { type ReactNode, useEffect, useRef } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import type { Selection } from "./flow";
import { languageLabel, languageName } from "./language-name";
import { SUBTITLE_LANGS } from "./study-lang";
import { TaskStatus } from "./TaskStatus";
import type { useSubtitleSearch } from "./useSubtitleSearch";

type Search = ReturnType<typeof useSubtitleSearch>;

interface Props {
  selection: Selection;
  locale: string;
  t: Translate;
  search: Search;
  /** The learner came from the player or from a chosen track and may go back to it. */
  onBack?: { label: MessageKey; run: () => void };
  /** Shown when the subtitle search needs a key that is not on this device yet. */
  keySetup?: ReactNode;
}

function describe(ranked: RankedCandidate, t: Translate): string {
  const { candidate } = ranked;
  const parts = [candidate.release || t("watch.track.noName")];
  if (candidate.downloads !== undefined)
    parts.push(`${candidate.downloads} ${t("watch.track.downloads")}`);
  if (candidate.hearingImpaired) parts.push(t("watch.track.sdh"));
  if (candidate.fps) parts.push(`${candidate.fps} fps`);
  return parts.join(" · ");
}

const REASONS: Record<string, MessageKey> = {
  weak: "watch.auto.reason.weak",
  "missing-data": "watch.auto.reason.missing",
  "wrong-language": "watch.auto.reason.wrongLang",
  length: "watch.auto.reason.length",
  failed: "watch.auto.reason.failed",
  cancelled: "watch.auto.cancelled",
};

export function TrackPicker({ selection, locale, t, search, onBack, keySetup }: Props) {
  const { state, lang } = search;
  const busy = state.phase === "searching" || state.phase === "downloading";
  const listHeading = useRef<HTMLParagraphElement>(null);
  // When the list replaces the progress text, keyboard and screen-reader users land on it.
  useEffect(() => {
    if (state.phase === "list") listHeading.current?.focus();
  }, [state.phase]);
  const progress =
    state.phase === "downloading"
      ? `${t("watch.auto.downloading")} ${state.working ?? ""}…`
      : `${t("watch.auto.searching")} ${languageName(locale, lang)}…`;
  const reasonKey = state.reason ? REASONS[state.reason] : undefined;
  const currentId = state.chosen?.id;

  return (
    <div className="step">
      <label htmlFor="sub-lang">{t("watch.track.lang")}</label>
      <select
        id="sub-lang"
        value={lang}
        disabled={busy}
        onChange={(e) => search.changeLang(selection, e.target.value)}
      >
        {SUBTITLE_LANGS.map((code) => (
          <option key={code} value={code}>
            {languageLabel(locale, code)}
          </option>
        ))}
      </select>
      <div className="progress">
        <p role="status" className="hint">
          {busy ? progress : ""}
        </p>
        {busy && (
          <button type="button" onClick={search.cancel}>
            {t("watch.auto.cancel")}
          </button>
        )}
      </div>
      <TaskStatus busy={false} error={state.error} detail={state.detail} t={t} />
      {state.error === "watch.error.needKeys" && keySetup}
      {state.phase === "list" && !(state.error && !state.ranked) && (
        <>
          <p ref={listHeading} tabIndex={-1} className="hint">
            {reasonKey ? `${t(reasonKey)} ` : ""}
            {state.ranked?.length ? t("watch.auto.pickHint") : t("watch.track.none")}
          </p>
          <ol className="choices">
            {state.ranked?.map((ranked, index) => (
              <li key={ranked.candidate.id}>
                <button type="button" onClick={() => search.pick(selection, ranked)}>
                  {ranked.candidate.id === currentId ? (
                    <strong>{t("watch.auto.current")} </strong>
                  ) : (
                    index === 0 && <strong>{t("watch.track.best")} </strong>
                  )}
                  {describe(ranked, t)}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      <label className="file-button">
        <Icon name="file" />
        {t("watch.track.upload")}
        <input
          type="file"
          accept=".srt,.vtt"
          disabled={state.phase === "downloading"}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) search.upload(selection, file);
          }}
        />
      </label>
      {onBack && (
        <button type="button" onClick={onBack.run}>
          {t(onBack.label)}
        </button>
      )}
    </div>
  );
}

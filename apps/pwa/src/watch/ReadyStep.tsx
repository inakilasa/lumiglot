import type { Profile, StoredTrack } from "@lumiglot/core";
import { BeforeWatching } from "../chapter/BeforeWatching";
import { TvExportPanel } from "../export/TvExportPanel";
import type { Translate } from "../i18n/i18n";
import { useUiMode } from "../ui-mode/UiModeContext";
import type { Selection } from "./flow";
import { NativeStep } from "./NativeStep";
import type { useSubtitleSearch } from "./useSubtitleSearch";

interface Props {
  track: StoredTrack;
  selection: Selection;
  search: ReturnType<typeof useSubtitleSearch>;
  profile: Profile;
  locale: string;
  t: Translate;
  onOpen: () => void;
  onPrepare: () => void;
  onTrack: (track: StoredTrack) => void;
}

const base = (lang: string) => lang.split("-")[0] ?? lang;

function languageName(locale: string, code: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Opening the film is always one press away; the native line and the choice never hold it back. */
export function ReadyStep({
  track,
  selection,
  search,
  profile,
  locale,
  t,
  onOpen,
  onPrepare,
  onTrack,
}: Props) {
  const { show } = useUiMode();
  const { chosen, native } = search.state;
  const name = chosen
    ? chosen.release || t("watch.track.noName")
    : `${t("watch.auto.own")} (${track.source.ref})`;
  const wantsNativeStep = base(track.lang) !== base(profile.nativeLang);
  return (
    <div className="step">
      <p role="status" className="feedback ok">
        {t("watch.ready")} {track.cues.length} {t("watch.lines")}
      </p>
      <p className="chosen">
        {t("watch.auto.chosen")} <strong>{name}</strong> · {languageName(locale, track.lang)}
      </p>
      <BeforeWatching track={track} profile={profile} onPrepare={onPrepare} t={t} />
      <button type="button" onClick={() => search.openList(selection)}>
        {t("watch.auto.change")}
      </button>
      {native === "searching" && !track.native && (
        <p role="status" className="hint">
          {t("watch.auto.nativeSearching")}
        </p>
      )}
      {native === "missing" && !track.native && wantsNativeStep && (
        <p role="status" className="hint">
          {t("watch.auto.nativeMissing")}
        </p>
      )}
      {wantsNativeStep && native !== "searching" && (
        <NativeStep
          track={track}
          selection={selection}
          nativeLang={profile.nativeLang}
          locale={locale}
          t={t}
          onChange={(next) => {
            search.replaceTrack(next);
            onTrack(next);
          }}
        />
      )}
      {show("tvExport") && <TvExportPanel track={track} profile={profile} t={t} />}
      <button type="button" className="primary" onClick={onOpen}>
        {t("watch.openPlayer")}
      </button>
    </div>
  );
}

import type { Profile, StoredTrack } from "@lumiglot/core";
import type { ReactNode } from "react";
import { TvExportPanel } from "../export/TvExportPanel";
import type { Translate } from "../i18n/i18n";
import { useUiMode } from "../ui-mode/UiModeContext";

interface Props {
  track: StoredTrack;
  profile: Profile;
  /** Listening without subtitles is switched on. */
  blindOn: boolean;
  difficulty: ReactNode;
  /** Words before the film, review after it. */
  chapter: ReactNode;
  /** "Subtitles chosen: … Change". */
  source: ReactNode;
  recent: ReactNode;
  blind: ReactNode;
  t: Translate;
}

/** About this film: which subtitles, the last lines, and the advanced tools. */
export function MoreContent(props: Props) {
  const { t } = props;
  const { mode, show } = useUiMode();
  return (
    <>
      {props.source}
      {props.difficulty}
      {props.chapter}
      {props.recent}
      {mode === "simple" && props.blindOn && <h4>{t("player.moreActive")}</h4>}
      {show("blindListening", props.blindOn) && props.blind}
      {show("tvExport") && <TvExportPanel track={props.track} profile={props.profile} t={t} />}
    </>
  );
}

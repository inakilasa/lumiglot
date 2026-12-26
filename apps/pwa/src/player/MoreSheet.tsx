import type { Profile, StoredTrack } from "@lumiglot/core";
import type { CefrLevel } from "@lumiglot/nlp";
import type { ReactNode } from "react";
import type { ProfilePatch } from "../data/profile";
import { TvExportPanel } from "../export/TvExportPanel";
import type { Translate } from "../i18n/i18n";
import { LinkStatusLine } from "../link/LinkStatusLine";
import { useUiMode } from "../ui-mode/UiModeContext";
import { DisplayPrefs, type DisplaySettings } from "./DisplayPrefs";
import { LevelPicker } from "./LevelPicker";

interface Props {
  track: StoredTrack;
  profile: Profile;
  display: DisplaySettings;
  onProfile: (patch: ProfilePatch) => void;
  /** Word frequency exists for this language (hard words, level). */
  canHighlight: boolean;
  difficulty: ReactNode;
  hasNative: boolean;
  /** "Subtitles chosen: … Change". */
  source: ReactNode;
  recent: ReactNode;
  blind: ReactNode;
  /** Where the film time comes from (Jellyfin), when not this phone. */
  sourceLine: ReactNode;
  held: boolean;
  cuesRefused: boolean;
  t: Translate;
}

/** Everything secondary: which subtitles, last lines, level, display, then the advanced tools. */
export function MoreContent(props: Props) {
  const { display, t } = props;
  const { mode, show } = useUiMode();
  const nativeActive = display.nativeMode !== "auto";
  const advanced = (
    <>
      {show("blindListening", display.blind) && props.blind}
      {show("tvExport") && <TvExportPanel track={props.track} profile={props.profile} t={t} />}
    </>
  );
  return (
    <>
      {props.source}
      {props.difficulty}
      {props.recent}
      {props.canHighlight && (
        <LevelPicker
          level={props.profile.cefr as CefrLevel}
          onChange={(cefr) => props.onProfile({ cefr })}
          t={t}
        />
      )}
      <section className="more-display" aria-labelledby="more-display-title">
        <h4 id="more-display-title">{t("display.title")}</h4>
        <DisplayPrefs
          display={props.profile.display}
          canHighlight={props.canHighlight}
          hasNative={props.hasNative}
          showPreviousLine={show("previousLine", display.previousLine)}
          showNativeOptions={show("nativeLineOptions", nativeActive)}
          onChange={(changed) => props.onProfile({ display: changed })}
          t={t}
        />
      </section>
      {props.sourceLine}
      <LinkStatusLine t={t} held={props.held} cuesRefused={props.cuesRefused} />
      {mode === "simple" && display.blind && <h4>{t("player.moreActive")}</h4>}
      {advanced}
    </>
  );
}

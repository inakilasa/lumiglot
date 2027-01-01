import type { Profile } from "@lumiglot/core";
import { changeLevel, levelFor } from "../data/level";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { useUiMode } from "../ui-mode/UiModeContext";
import { DisplayPrefs, type DisplaySettings } from "./DisplayPrefs";
import { LevelPicker } from "./LevelPicker";
import { ModePicker } from "./ModePicker";
import { SizeControls } from "./SizeControls";
import type { useSubtitleMode } from "./useSubtitleMode";

interface Props {
  profile: Profile;
  display: DisplaySettings;
  onProfile: (patch: ProfilePatch) => void;
  modeState: ReturnType<typeof useSubtitleMode>;
  /** Enters the black view; absent when it is already on. */
  onBlack?: () => void;
  /** Language of the film: its words have their own level. */
  lang: string;
  /** Word frequency exists for this language (hard words, level). */
  canHighlight: boolean;
  /** The level picker matters only while words are marked or glossed by level. */
  showLevel: boolean;
  hasNative: boolean;
  t: Translate;
}

/** «Subtitles»: what is shown, how big, on black, and for which level. */
export function ViewContent(props: Props) {
  const { profile, display, onProfile, modeState, t } = props;
  const { show } = useUiMode();
  const setDisplay = (changed: Profile["display"]) => onProfile({ display: changed });
  return (
    <>
      <ModePicker
        mode={modeState.mode}
        onChange={modeState.pick}
        notice={modeState.notice}
        onRetry={modeState.retry}
        t={t}
      />
      <SizeControls display={profile.display} onChange={setDisplay} t={t} />
      {props.onBlack && (
        <div className="black-view">
          <button type="button" aria-describedby="black-view-help" onClick={props.onBlack}>
            {t("player.focusEnter")}
          </button>
          <p className="hint" id="black-view-help">
            {t("player.focusHelp")}
          </p>
        </div>
      )}
      {props.showLevel && (
        <LevelPicker
          level={levelFor(profile, props.lang)}
          onChange={(level) => onProfile(changeLevel(profile, props.lang, level))}
          t={t}
        />
      )}
      <DisplayPrefs
        display={profile.display}
        canHighlight={props.canHighlight}
        hasNative={props.hasNative}
        showPreviousLine={show("previousLine", display.previousLine)}
        showNativeOptions={show("nativeLineOptions", display.nativeMode !== "auto")}
        onChange={setDisplay}
        t={t}
      />
    </>
  );
}

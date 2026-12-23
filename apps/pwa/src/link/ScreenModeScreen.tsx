import { formatClock, type Profile } from "@lumiglot/core";
import { useState } from "react";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { DisplayPrefs, displayWithDefaults } from "../player/DisplayPrefs";
import { FocusControls, isInteractive } from "../player/FocusControls";
import { GlossaryStrip } from "../player/GlossaryStrip";
import { LevelPicker } from "../player/LevelPicker";
import { ModePicker } from "../player/ModePicker";
import { SubtitleView } from "../player/SubtitleView";
import { useFocusControls } from "../player/useFocusControls";
import { useHardWords } from "../player/useHardWords";
import { useSubtitleMode } from "../player/useSubtitleMode";
import { useWakeLock } from "../player/useWakeLock";
import { LinkFactsPanel } from "./LinkFactsPanel";
import { ScreenNotice } from "./ScreenNotice";
import { useLinkService, useLinkSnapshot } from "./useLinkService";
import { useScreenFeed } from "./useScreenFeed";

interface Props {
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  t: Translate;
  onLeave: () => void;
}

/**
 * This device shows the subtitles of the film open on a linked phone (M7c-T5). The subtitle
 * mode is this device's own (it needs this device's dictionary and level, and the learner sits
 * in front of it); the phone is the remote. Look-up only here: words are saved on the phone.
 */
export default function ScreenModeScreen({ profile, onProfile, t, onLeave }: Props) {
  const service = useLinkService();
  const snapshot = useLinkSnapshot(service);
  const feed = useScreenFeed(service, snapshot?.film?.id ?? null);
  const lang = snapshot?.film?.lang ?? "und";
  const display = displayWithDefaults(profile.display);
  const { cues, native, timeMs } = feed;
  const modeState = useSubtitleMode(profile, lang, native.size > 0, onProfile);
  const { layers, dictionary, notice } = modeState;
  const { frequency, pack, isHard, autoMode } = useHardWords(lang, profile.cefr);
  useWakeLock(true);
  const [focus, setFocus] = useState(false);
  const { hidden, reveal, hide, pin } = useFocusControls(focus);
  const toggleFocus = () => {
    hide();
    setFocus((on) => !on);
  };
  const showLines = cues !== null && timeMs !== null && !feed.held;

  return (
    <section
      className={focus ? "player screen-mode focus" : "player screen-mode"}
      aria-labelledby="screen-title"
      onClick={(event) => {
        if (focus && !isInteractive(event.target)) reveal();
      }}
      onKeyDown={(event) => {
        if (focus && event.key === "Escape") hide();
      }}
    >
      <FocusControls enabled={focus} hidden={hidden} reveal={reveal}>
        <h2 id="screen-title">{snapshot?.film?.title || t("link.screen.title")}</h2>
        {timeMs !== null && (
          <p className="clock">
            <span className="visually-hidden">{t("player.time")}: </span>
            <time dateTime={`PT${Math.floor(timeMs / 1000)}S`}>{formatClock(timeMs)}</time>
          </p>
        )}
      </FocusControls>
      <div className="stage-wrap">
        <div className="stage">
          {showLines && (
            <SubtitleView
              cues={cues}
              lang={lang}
              timeMs={timeMs}
              t={t}
              isHard={frequency && display.highlight ? isHard : undefined}
              showPrevious={display.previousLine}
              fontScale={display.fontScale}
              native={native}
              nativeLang={profile.nativeLang}
              nativeMode={layers.nativeLine ? display.nativeMode : "off"}
              autoMode={autoMode}
              pack={pack}
              learnerLang={profile.nativeLang}
            />
          )}
          {showLines && layers.wordGlosses && (
            <GlossaryStrip
              cues={cues}
              lang={lang}
              timeMs={timeMs}
              pack={pack}
              dictionary={dictionary}
              notice={notice}
              isHard={frequency ? isHard : undefined}
              t={t}
            />
          )}
          <ScreenNotice snapshot={snapshot} feed={feed} t={t} />
        </div>
      </div>
      <FocusControls enabled={focus} hidden={hidden} reveal={reveal}>
        <button type="button" className="primary focus-toggle" onClick={toggleFocus}>
          {t(focus ? "player.focusLeave" : "player.focusEnter")}
        </button>
        <ModePicker
          mode={modeState.mode}
          onChange={modeState.pick}
          notice={notice}
          onRetry={modeState.retry}
          t={t}
        />
        {frequency && (display.highlight || layers.wordGlosses) && (
          <LevelPicker level={profile.cefr} onChange={(cefr) => onProfile({ cefr })} t={t} />
        )}
        <DisplayPrefs
          display={profile.display}
          canHighlight={frequency !== null}
          hasNative={native.size > 0 && (layers.nativeLine || display.subtitleMode === undefined)}
          onChange={(changed) => onProfile({ display: changed })}
          t={t}
        />
        <p className="hint">{t("link.screen.lookupOnly")}</p>
        <p className="hint">{t("link.screen.memory")}</p>
        <p className="hint">{t("link.screen.keepOpen")}</p>
        <LinkFactsPanel service={service} onOpenChange={pin} t={t} />
        <button type="button" onClick={onLeave}>
          {t("link.screen.leave")}
        </button>
        {focus && (
          <button type="button" onClick={hide}>
            {t("player.hideControls")}
          </button>
        )}
      </FocusControls>
    </section>
  );
}

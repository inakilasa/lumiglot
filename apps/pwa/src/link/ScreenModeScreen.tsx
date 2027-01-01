import { formatClock, type Profile } from "@lumiglot/core";
import { filmColour } from "@lumiglot/ui";
import { useRef, useState } from "react";
import { useFilmColour } from "../app/useFilmColour";
import { changeLevel, levelFor } from "../data/level";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { DisplayPrefs, displayWithDefaults, FONT_SCALE } from "../player/DisplayPrefs";
import { FocusControls, isInteractive } from "../player/FocusControls";
import { GlossaryStrip } from "../player/GlossaryStrip";
import { LevelPicker } from "../player/LevelPicker";
import { ModePicker } from "../player/ModePicker";
import { SizeControls } from "../player/SizeControls";
import { SubtitleView } from "../player/SubtitleView";
import { useFocusControls } from "../player/useFocusControls";
import { useHardWords } from "../player/useHardWords";
import { useSubtitleMode } from "../player/useSubtitleMode";
import { useWakeLock } from "../player/useWakeLock";
import { LinkFactsPanel } from "./LinkFactsPanel";
import { RemoteControls } from "./RemoteControls";
import { ScreenHints } from "./ScreenHints";
import { ScreenNotice } from "./ScreenNotice";
import { UseHere } from "./UseHereButton";
import { useFitText } from "./useFitText";
import { useLinkService, useLinkSnapshot } from "./useLinkService";
import { useScreenFeed } from "./useScreenFeed";
import { useScreenSave } from "./useScreenSave";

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
  const { frequency, pack, isHard, marksIn, level, autoMode } = useHardWords(
    lang,
    levelFor(profile, lang),
  );
  const save = useScreenSave(snapshot);
  const title = snapshot?.film?.title;
  useFilmColour(title ? filmColour(title) : null);
  useWakeLock(true);
  const [focus, setFocus] = useState(false);
  const { hidden, reveal, hide, pin } = useFocusControls(focus);
  const toggleFocus = () => {
    hide();
    setFocus((on) => !on);
  };
  // The size here is the screen's own: the phone's player keeps its size.
  const screenScale = Math.min(
    FONT_SCALE.max,
    Math.max(FONT_SCALE.min, display.screenFontScale ?? 1),
  );
  const fitBox = useRef<HTMLDivElement>(null);
  useFitText(fitBox, screenScale);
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
      <div className="stage-wrap">
        <div className="stage">
          <div className="fit-box" ref={fitBox}>
            <div className="fit-inner">
              {showLines && (
                <SubtitleView
                  cues={cues}
                  lang={lang}
                  timeMs={timeMs}
                  t={t}
                  marksIn={frequency && display.highlight ? marksIn : undefined}
                  showPrevious={display.previousLine}
                  fontScale={1}
                  native={native}
                  nativeLang={profile.nativeLang}
                  nativeMode={layers.nativeLine ? display.nativeMode : "off"}
                  autoMode={autoMode}
                  pack={pack}
                  learnerLang={profile.nativeLang}
                  onSave={save}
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
                  level={level}
                  t={t}
                />
              )}
            </div>
          </div>
          <ScreenNotice snapshot={snapshot} feed={feed} t={t} />
          <UseHere t={t} />
        </div>
      </div>
      <FocusControls enabled={focus} hidden={hidden} reveal={reveal}>
        <div className="screen-meta">
          <h2 id="screen-title">{title || t("link.screen.title")}</h2>
          {timeMs !== null && (
            <p className="screen-clock">
              <span className="visually-hidden">{t("player.time")}: </span>
              <time dateTime={`PT${Math.floor(timeMs / 1000)}S`}>{formatClock(timeMs)}</time>
            </p>
          )}
        </div>
        <RemoteControls service={service} snapshot={snapshot} timeMs={timeMs} t={t} />
      </FocusControls>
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
          <LevelPicker
            level={levelFor(profile, lang)}
            onChange={(level) => onProfile(changeLevel(profile, lang, level))}
            t={t}
          />
        )}
        <h3>{t("display.title")}</h3>
        <SizeControls
          display={{ ...profile.display, fontScale: screenScale }}
          onChange={(changed) =>
            onProfile({ display: { ...profile.display, screenFontScale: changed.fontScale } })
          }
          t={t}
        />
        <DisplayPrefs
          display={{ ...profile.display, fontScale: screenScale }}
          showPreviousLine
          showNativeOptions
          canHighlight={frequency !== null}
          hasNative={native.size > 0 && (layers.nativeLine || display.subtitleMode === undefined)}
          onChange={(changed) =>
            onProfile({
              display: {
                ...changed,
                fontScale: profile.display.fontScale,
                screenFontScale: changed.fontScale,
              },
            })
          }
          t={t}
        />
        <ScreenHints canSave={save !== undefined} t={t} />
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

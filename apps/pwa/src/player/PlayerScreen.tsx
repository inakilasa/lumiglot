import { type Cue, formatClock, type Profile, type StoredTrack } from "@lumiglot/core";
import {
  autoNativeMode,
  englishPack,
  isAboveLevelByLemma,
  lineHasHardWords,
  type Selection,
  trackDifficulty,
} from "@lumiglot/nlp";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { studyDb } from "../data/db";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { ListenPanel } from "../mic/ListenPanel";
import { saveItem } from "../saved/store";
import { ClockButtons } from "./ClockButtons";
import { DifficultyBadge } from "./DifficultyBadge";
import { DisplayPrefs, displayWithDefaults } from "./DisplayPrefs";
import { GlossaryStrip } from "./GlossaryStrip";
import { LevelPicker } from "./LevelPicker";
import { ModePicker } from "./ModePicker";
import { nativeByCue } from "./nativeLines";
import { SubtitleView } from "./SubtitleView";
import { SyncControls } from "./SyncControls";
import type { PlayerClock } from "./useClock";
import { useFocusControls } from "./useFocusControls";
import { useFrequencyList } from "./useFrequencyList";
import { useManualSyncs } from "./useManualSyncs";
import { useSubtitleMode } from "./useSubtitleMode";
import { useWakeLock } from "./useWakeLock";

export function PlayerScreen({
  track,
  clock,
  profile,
  onProfile,
  t,
}: {
  track: StoredTrack;
  clock: PlayerClock;
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  t: Translate;
}) {
  useWakeLock(clock.running);
  const level = profile.cefr;
  const display = displayWithDefaults(profile.display);
  const nativeLines = useMemo(() => nativeByCue(track.native), [track.native]);
  const hasNative = nativeLines.size > 0;
  const modeState = useSubtitleMode(profile, track.lang, hasNative, onProfile);
  const { layers, dictionary, notice } = modeState;
  const frequency = useFrequencyList(track.lang);
  const pack = useMemo(() => (frequency === null ? null : englishPack(frequency)), [frequency]);
  const isHard = useCallback(
    (word: string) => pack !== null && isAboveLevelByLemma(word, pack, level),
    [pack, level],
  );
  const difficulty = useMemo(
    () => (pack === null ? undefined : trackDifficulty(track.cues, pack, isHard)),
    [track.cues, pack, isHard],
  );
  const autoMode = useCallback(
    (cue: Cue) => autoNativeMode(level, pack ? lineHasHardWords(cue.text, pack, level) : undefined),
    [pack, level],
  );
  const save = async (picked: Selection, cue: Cue) => {
    await saveItem(studyDb(), {
      lang: track.lang,
      kind: picked.kind,
      text: picked.text,
      sentence: cue.text,
      title: track.title,
      timestampMs: cue.startMs,
    });
  };
  const [focus, setFocus] = useState(false);
  const { hidden, reveal, hide, pin } = useFocusControls(focus);
  const toggleFocus = () => {
    hide();
    setFocus((on) => !on);
  };
  const seconds = Math.floor(clock.timeMs / 1000);
  const { manualSyncs, manual } = useManualSyncs();
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: tapping empty space is a pointer shortcut; the controls are always reachable by keyboard and screen reader.
    <section
      className={focus ? "player focus" : "player"}
      aria-labelledby="player-title"
      onClick={(event) => {
        if (focus && !isInteractive(event.target)) reveal();
      }}
      onKeyDown={(event) => {
        if (focus && event.key === "Escape") hide();
      }}
    >
      <FocusControls enabled={focus} hidden={hidden} reveal={reveal}>
        <h2 id="player-title">{track.title ?? t("player.title")}</h2>
        <p className="clock">
          <span className="visually-hidden">{t("player.time")}: </span>
          <time dateTime={`PT${seconds}S`}>{formatClock(clock.timeMs)}</time>
        </p>
        {difficulty && <DifficultyBadge difficulty={difficulty} t={t} />}
      </FocusControls>
      <div className="stage-wrap">
        <div className="search-slot" ref={setSlot} />
        <div className="stage">
          <SubtitleView
            key={track.id}
            cues={track.cues}
            lang={track.lang}
            timeMs={clock.timeMs}
            t={t}
            isHard={frequency && display.highlight ? isHard : undefined}
            showPrevious={display.previousLine}
            fontScale={display.fontScale}
            native={nativeLines}
            nativeLang={track.native?.lang ?? "und"}
            nativeMode={layers.nativeLine ? display.nativeMode : "off"}
            autoMode={autoMode}
            pack={pack}
            learnerLang={profile.nativeLang}
            onSave={save}
          />
          {layers.wordGlosses && (
            <GlossaryStrip
              key={`glossary-${track.id}`}
              cues={track.cues}
              lang={track.lang}
              timeMs={clock.timeMs}
              pack={pack}
              dictionary={dictionary}
              notice={notice}
              isHard={frequency ? isHard : undefined}
              t={t}
            />
          )}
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
          <LevelPicker level={level} onChange={(cefr) => onProfile({ cefr })} t={t} />
        )}
        <DisplayPrefs
          display={profile.display}
          canHighlight={frequency !== null}
          hasNative={hasNative && (layers.nativeLine || display.subtitleMode === undefined)}
          onChange={(changed) => onProfile({ display: changed })}
          t={t}
        />
        <ClockButtons
          running={clock.running}
          onNudge={manual(clock.nudge)}
          onToggle={manual(clock.toggle)}
          t={t}
        />
        <ListenPanel
          cues={track.cues}
          language={track.lang}
          onClock={clock.follow}
          clockNow={clock.now}
          manualSyncs={manualSyncs}
          onDiagnosticsOpen={pin}
          searchSlot={slot}
          t={t}
        />
        <SyncControls
          cues={track.cues}
          timeMs={clock.timeMs}
          t={t}
          onSync={manual(clock.syncTo)}
          onSeek={manual(clock.seek)}
        />
        {focus && (
          <button type="button" onClick={hide}>
            {t("player.hideControls")}
          </button>
        )}
      </FocusControls>
    </section>
  );
}

/** Taps on these keep their own meaning; anything else counts as "empty area". */
function isInteractive(target: EventTarget): boolean {
  return (
    target instanceof Element &&
    target.closest("button, a, input, select, summary, label, details, .controls, .word-panel") !==
      null
  );
}

/** Controls group: visually hidden in focus view, revealed by focus or interaction. */
function FocusControls({
  enabled,
  hidden,
  reveal,
  children,
}: {
  enabled: boolean;
  hidden: boolean;
  reveal: () => void;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: capture handlers only extend the auto-hide timer; the controls inside are the real widgets.
    <div
      className={hidden ? "controls controls-hidden" : "controls"}
      onFocusCapture={() => enabled && reveal()}
      onPointerDownCapture={() => enabled && !hidden && reveal()}
      onKeyDownCapture={() => enabled && !hidden && reveal()}
    >
      {children}
    </div>
  );
}

import { type Cue, formatClock, type Profile, type StoredTrack } from "@lumiglot/core";
import {
  autoNativeMode,
  englishPack,
  isAboveLevelByLemma,
  lineHasHardWords,
  type Selection,
  trackDifficulty,
} from "@lumiglot/nlp";
import { useCallback, useMemo } from "react";
import { studyDb } from "../data/db";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { ListenPanel } from "../mic/ListenPanel";
import { saveItem } from "../saved/store";
import { DifficultyBadge } from "./DifficultyBadge";
import { DisplayPrefs, displayWithDefaults } from "./DisplayPrefs";
import { GlossaryStrip } from "./GlossaryStrip";
import { LevelPicker } from "./LevelPicker";
import { nativeByCue } from "./nativeLines";
import { SubtitleView } from "./SubtitleView";
import { SyncControls } from "./SyncControls";
import type { PlayerClock } from "./useClock";
import { useFrequencyList } from "./useFrequencyList";
import { useWakeLock } from "./useWakeLock";

const NUDGE_MS = 500;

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
  const seconds = Math.floor(clock.timeMs / 1000);

  return (
    <section className="player" aria-labelledby="player-title">
      <h2 id="player-title">{track.title ?? t("player.title")}</h2>
      <p className="clock">
        <span className="visually-hidden">{t("player.time")}: </span>
        <time dateTime={`PT${seconds}S`}>{formatClock(clock.timeMs)}</time>
      </p>
      {difficulty && <DifficultyBadge difficulty={difficulty} t={t} />}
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
        nativeMode={display.nativeMode}
        autoMode={autoMode}
        pack={pack}
        learnerLang={profile.nativeLang}
        onSave={save}
      />
      <GlossaryStrip
        key={`glossary-${track.id}`}
        cues={track.cues}
        lang={track.lang}
        timeMs={clock.timeMs}
        pack={pack}
        isHard={frequency && display.highlight ? isHard : undefined}
        t={t}
      />
      {frequency && display.highlight && (
        <LevelPicker level={level} onChange={(cefr) => onProfile({ cefr })} t={t} />
      )}
      <DisplayPrefs
        display={profile.display}
        canHighlight={frequency !== null}
        hasNative={nativeLines.size > 0}
        onChange={(changed) => onProfile({ display: changed })}
        t={t}
      />
      <div className="actions">
        <button
          type="button"
          aria-label={t("player.subsLater")}
          title={t("player.subsLater")}
          onClick={() => clock.nudge(-NUDGE_MS)}
        >
          {t("player.earlier")}
        </button>
        <button type="button" className="primary" onClick={clock.toggle}>
          {t(clock.running ? "player.pause" : "player.play")}
        </button>
        <button
          type="button"
          aria-label={t("player.subsEarlier")}
          title={t("player.subsEarlier")}
          onClick={() => clock.nudge(NUDGE_MS)}
        >
          {t("player.later")}
        </button>
      </div>
      <ListenPanel cues={track.cues} language={track.lang} onClock={clock.follow} t={t} />
      <SyncControls
        cues={track.cues}
        timeMs={clock.timeMs}
        t={t}
        onSync={clock.syncTo}
        onSeek={clock.seek}
      />
    </section>
  );
}

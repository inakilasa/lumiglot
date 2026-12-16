import { type Cue, formatClock, type StoredTrack } from "@lumiglot/core";
import { type CefrLevel, isAboveLevel, type Selection } from "@lumiglot/nlp";
import { useCallback } from "react";
import { studyDb } from "../data/db";
import type { Translate } from "../i18n/i18n";
import { saveItem } from "../saved/store";
import { LevelPicker } from "./LevelPicker";
import { SubtitleView } from "./SubtitleView";
import { SyncControls } from "./SyncControls";
import type { PlayerClock } from "./useClock";
import { useFrequencyList } from "./useFrequencyList";
import { useWakeLock } from "./useWakeLock";

const NUDGE_MS = 500;

export function PlayerScreen({
  track,
  clock,
  level,
  onLevel,
  t,
}: {
  track: StoredTrack;
  clock: PlayerClock;
  level: CefrLevel;
  onLevel: (level: CefrLevel) => void;
  t: Translate;
}) {
  useWakeLock(clock.running);
  const frequency = useFrequencyList(track.lang);
  const isHard = useCallback(
    (word: string) => frequency !== null && isAboveLevel(word, frequency, level),
    [frequency, level],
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
      <SubtitleView
        key={track.id}
        cues={track.cues}
        lang={track.lang}
        timeMs={clock.timeMs}
        t={t}
        isHard={frequency ? isHard : undefined}
        onSave={save}
      />
      {frequency && <LevelPicker level={level} onChange={onLevel} t={t} />}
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

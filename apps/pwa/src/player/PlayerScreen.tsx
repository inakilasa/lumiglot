import { type Cue, formatClock, type Profile, type StoredTrack } from "@lumiglot/core";
import { type Selection, trackDifficulty } from "@lumiglot/nlp";
import { type ReactNode, useMemo, useState } from "react";
import { studyDb } from "../data/db";
import type { ProfilePatch } from "../data/profile";
import { TvExportPanel } from "../export/TvExportPanel";
import type { Translate } from "../i18n/i18n";
import { LinkStatusLine } from "../link/LinkStatusLine";
import { useLinkService, useLinkSnapshot } from "../link/useLinkService";
import { ListenPanel } from "../mic/ListenPanel";
import { saveItem } from "../saved/store";
import { useBlindStats } from "../stats/useBlindStats";
import { BlindSwitch } from "./BlindControls";
import { BlindGlossary } from "./BlindGlossary";
import { ClockButtons } from "./ClockButtons";
import { DifficultyBadge } from "./DifficultyBadge";
import { DisplayPrefs, displayWithDefaults } from "./DisplayPrefs";
import { FocusControls, isInteractive } from "./FocusControls";
import { GlossaryStrip } from "./GlossaryStrip";
import { LevelPicker } from "./LevelPicker";
import { ModePicker } from "./ModePicker";
import { nativeByCue } from "./nativeLines";
import { RecentLines } from "./RecentLines";
import { SubtitleView } from "./SubtitleView";
import { SyncControls } from "./SyncControls";
import { useBlind } from "./useBlind";
import type { PlayerClock } from "./useClock";
import { useFocusControls } from "./useFocusControls";
import { useHardWords } from "./useHardWords";
import { useManualSyncs } from "./useManualSyncs";
import { useSubtitleMode } from "./useSubtitleMode";
import { useWakeLock } from "./useWakeLock";

export function PlayerScreen({
  track,
  clock,
  profile,
  onProfile,
  onHold,
  held = false,
  cuesRefused = false,
  subtitleName,
  onChangeSubtitles,
  sourceLine,
  t,
}: {
  track: StoredTrack;
  clock: PlayerClock;
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  /** The subtitles are held while a new lock is searched (linked screens hold too). */
  onHold?: (held: boolean) => void;
  /** The subtitles are held now (a linked screen waits too). */
  held?: boolean;
  /** This film is too large to send to a linked screen. */
  cuesRefused?: boolean;
  /** Which subtitles are in use and a way to pick others (M7d-T1); the black view never shows it. */
  subtitleName?: string;
  onChangeSubtitles?: (() => void) | undefined;
  /** Where the film time comes from when it is not this phone (a Jellyfin session, ADR-0017). */
  sourceLine?: ReactNode;
  t: Translate;
}) {
  useWakeLock(clock.running);
  const level = profile.cefr;
  const display = displayWithDefaults(profile.display);
  const nativeLines = useMemo(() => nativeByCue(track.native), [track.native]);
  const hasNative = nativeLines.size > 0;
  const modeState = useSubtitleMode(profile, track.lang, hasNative, onProfile);
  const { layers, dictionary, notice } = modeState;
  const { frequency, pack, isHard, autoMode } = useHardWords(track.lang, level);
  const difficulty = useMemo(
    () => (pack === null ? undefined : trackDifficulty(track.cues, pack, isHard)),
    [track.cues, pack, isHard],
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
  const linked = useLinkSnapshot(useLinkService())?.phase === "linked";
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const blind = useBlind(track.cues, clock.timeMs, held, display.blind);
  useBlindStats(blind.counts, track.lang);
  const revealedCue = blind.view.revealed === null ? undefined : track.cues[blind.view.revealed];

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
            blind={display.blind ? blind.view : undefined}
          />
          {layers.wordGlosses && !display.blind && (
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
          {display.blind && layers.wordGlosses && frequency && (
            <BlindGlossary
              cue={revealedCue}
              lang={track.lang}
              dictionary={dictionary}
              pack={pack}
              notice={notice}
              isHard={isHard}
              t={t}
            />
          )}
        </div>
      </div>
      {!focus && onChangeSubtitles && (
        <p className="subtitle-source">
          {t("watch.auto.chosen")} <strong>{subtitleName}</strong>{" "}
          <button type="button" onClick={onChangeSubtitles}>
            {t("watch.auto.change")}
          </button>
        </p>
      )}
      {!focus && (
        <RecentLines
          key={track.id}
          cues={track.cues}
          lang={track.lang}
          timeMs={clock.timeMs}
          t={t}
          isHard={frequency && display.highlight ? isHard : undefined}
          pack={pack}
          learnerLang={profile.nativeLang}
          onSave={save}
          defaultOpen={linked}
          blind={
            display.blind ? { revealed: blind.view.revealed, onAsked: blind.asked } : undefined
          }
        />
      )}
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
        <BlindSwitch
          on={display.blind}
          onChange={(blindOn) => onProfile({ display: { ...display, blind: blindOn } })}
          counts={blind.counts}
          linked={linked}
          view={blind.view}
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
        {sourceLine}
        <LinkStatusLine t={t} held={held} cuesRefused={cuesRefused} />
        <ClockButtons
          running={clock.running}
          onNudge={manual(clock.nudge)}
          onToggle={manual(clock.toggle)}
          t={t}
        />
        {/* One source of film time: the microphone never fights the followed player. */}
        {!sourceLine && (
          <ListenPanel
            cues={track.cues}
            language={track.lang}
            onClock={clock.follow}
            clockNow={clock.now}
            manualSyncs={manualSyncs}
            onDiagnosticsOpen={pin}
            {...(onHold ? { onHold } : {})}
            searchSlot={slot}
            textless={display.blind}
            t={t}
          />
        )}
        <TvExportPanel track={track} profile={profile} t={t} />
        <SyncControls
          cues={track.cues}
          timeMs={clock.timeMs}
          t={t}
          onSync={manual(clock.syncTo)}
          onSeek={manual(clock.seek)}
          blind={display.blind}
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

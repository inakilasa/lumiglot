import type { Cue, Profile, StoredTrack } from "@lumiglot/core";
import type { Selection } from "@lumiglot/nlp";
import type { ReactNode } from "react";
import { AfterWatching } from "../chapter/AfterWatching";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { BlindSwitch } from "./BlindControls";
import type { DisplaySettings } from "./DisplayPrefs";
import { Dock } from "./Dock";
import { LinkSheet } from "./LinkSheet";
import { MoreContent } from "./MoreSheet";
import type { PlayerProps } from "./player-props";
import { RecentLines } from "./RecentLines";
import { Sheet } from "./Sheet";
import { SyncSheet } from "./SyncSheet";
import type { useBlind } from "./useBlind";
import type { useFocusControls } from "./useFocusControls";
import type { useHardWords } from "./useHardWords";
import { useManualSyncs } from "./useManualSyncs";
import type { usePlayerSheets } from "./usePlayerSheets";
import type { useSubtitleMode } from "./useSubtitleMode";
import { ViewContent } from "./ViewSheet";

interface Props {
  props: PlayerProps;
  track: StoredTrack;
  profile: Profile;
  display: DisplaySettings;
  onProfile: (patch: ProfilePatch) => void;
  save: (picked: Selection, cue: Cue) => Promise<void>;
  hard: ReturnType<typeof useHardWords>;
  modeState: ReturnType<typeof useSubtitleMode>;
  blind: ReturnType<typeof useBlind>;
  linked: boolean;
  focus: boolean;
  onToggleFocus: () => void;
  focusControls: ReturnType<typeof useFocusControls>;
  slot: HTMLElement | null;
  sheets: ReturnType<typeof usePlayerSheets>;
  hasNative: boolean;
  /** How hard this film is for the level, shown in «More». */
  difficulty: ReactNode;
  t: Translate;
}

/** The dock and its panels. In the black view they wait for a tap. */
export function PlayerControls(p: Props) {
  const { props, track, display, onProfile, modeState, blind, t } = p;
  const { clock } = props;
  const { sheet, toggle, close, onAttention, listening, onPhase } = p.sheets;
  const { manualSyncs, manual } = useManualSyncs();
  const frequency = p.hard.frequency !== null;
  const setDisplay = (patch: Partial<DisplaySettings>) =>
    onProfile({ display: { ...display, ...patch } });
  const source = props.onChangeSubtitles && (
    <p className="subtitle-source">
      <span>
        {t("watch.auto.chosen")} <strong>{props.subtitleName}</strong>
      </span>
      <button type="button" className="quiet" onClick={props.onChangeSubtitles}>
        {t("watch.auto.change")}
      </button>
    </p>
  );
  const recent = (
    <RecentLines
      key={track.id}
      cues={track.cues}
      lang={track.lang}
      timeMs={clock.timeMs}
      t={t}
      marksIn={frequency && display.highlight ? p.hard.marksIn : undefined}
      pack={p.hard.pack}
      learnerLang={props.profile.nativeLang}
      onSave={p.save}
      defaultOpen={p.linked}
      blind={display.blind ? { revealed: blind.view.revealed, onAsked: blind.asked } : undefined}
    />
  );
  const chapter = (props.onPrepare || props.onQuiz) && (
    <div className="actions">
      {props.onPrepare && frequency && (
        <button type="button" onClick={props.onPrepare}>
          {t("prepare.open")}
        </button>
      )}
      {props.onQuiz && (
        <button type="button" onClick={props.onQuiz}>
          {t("quiz.open")}
        </button>
      )}
    </div>
  );
  return (
    <div className="player-bar">
      {props.onQuiz && (
        <AfterWatching track={track} timeMs={clock.timeMs} onQuiz={props.onQuiz} t={t} />
      )}
      {/* A phone that drives a linked screen reads and saves from the last lines: kept in sight. */}
      {p.linked && !p.focus && recent}
      <Dock
        running={clock.running}
        onToggleClock={manual(clock.toggle)}
        listening={listening}
        sheet={sheet}
        onSheet={toggle}
        t={t}
      />
      {p.focus && (
        <div className="actions focus-actions">
          <button type="button" className="quiet" onClick={p.onToggleFocus}>
            {t("player.focusLeave")}
          </button>
          <button type="button" className="quiet" onClick={p.focusControls.hide}>
            {t("player.hideControls")}
          </button>
        </div>
      )}
      <SyncSheet
        props={props}
        cues={track.cues}
        language={track.lang}
        open={sheet === "sync"}
        onClose={close}
        manualSyncs={manualSyncs}
        manual={manual}
        onDiagnosticsOpen={p.focusControls.pin}
        slot={p.slot}
        textless={display.blind}
        onPhase={onPhase}
        onAttention={onAttention}
        t={t}
      />
      {/* On black the way out is already in sight: the panel does not repeat it. */}
      <Sheet name="view" open={sheet === "view"} title={t("player.view")} onClose={close} t={t}>
        <ViewContent
          profile={props.profile}
          display={display}
          onProfile={onProfile}
          modeState={modeState}
          {...(p.focus ? {} : { onBlack: p.onToggleFocus })}
          lang={track.lang}
          canHighlight={frequency}
          showLevel={frequency && (display.highlight || modeState.layers.wordGlosses)}
          hasNative={
            p.hasNative && (modeState.layers.nativeLine || display.subtitleMode === undefined)
          }
          t={t}
        />
      </Sheet>
      <Sheet name="more" open={sheet === "more"} title={t("player.more")} onClose={close} t={t}>
        <MoreContent
          track={track}
          profile={props.profile}
          blindOn={display.blind}
          difficulty={p.difficulty}
          chapter={chapter}
          source={source}
          recent={p.linked ? null : recent}
          blind={
            <BlindSwitch
              on={display.blind}
              onChange={(on) => setDisplay({ blind: on })}
              counts={blind.counts}
              linked={p.linked}
              view={blind.view}
              t={t}
            />
          }
          t={t}
        />
      </Sheet>
      <LinkSheet
        open={sheet === "link"}
        onClose={close}
        pin={p.focusControls.pin}
        locale={props.locale}
        t={t}
      />
    </div>
  );
}

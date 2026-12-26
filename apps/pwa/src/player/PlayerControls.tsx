import type { Cue, Profile, StoredTrack } from "@lumiglot/core";
import type { Selection } from "@lumiglot/nlp";
import { useState } from "react";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { ListenPanel } from "../mic/ListenPanel";
import { Icon } from "../ui/Icon";
import { BlindSwitch } from "./BlindControls";
import type { DisplaySettings } from "./DisplayPrefs";
import { ModePicker } from "./ModePicker";
import { MoreContent } from "./MoreSheet";
import type { PlayerProps } from "./PlayerScreen";
import { QuickRow } from "./QuickRow";
import { RecentLines } from "./RecentLines";
import { Sheet, type SheetName } from "./Sheet";
import { SizeControls } from "./SizeControls";
import { SyncControls } from "./SyncControls";
import { TimingControls } from "./TimingSheet";
import type { useBlind } from "./useBlind";
import type { useFocusControls } from "./useFocusControls";
import type { useHardWords } from "./useHardWords";
import { useManualSyncs } from "./useManualSyncs";
import type { useSubtitleMode } from "./useSubtitleMode";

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
  onListenPhase: (phase: string) => void;
  hasNative: boolean;
  t: Translate;
}

/** Mode, Sync, the quick row and their panels. In the black view they wait for a tap. */
export function PlayerControls(p: Props) {
  const { props, track, display, onProfile, modeState, blind, t } = p;
  const { clock } = props;
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const toggle = (name: SheetName) => setSheet((open) => (open === name ? null : name));
  const close = () => setSheet(null);
  const { manualSyncs, manual } = useManualSyncs();
  const [listening, setListening] = useState(false);
  const onPhase = (phase: string) => {
    setListening(phase !== "idle");
    p.onListenPhase(phase);
  };
  const frequency = p.hard.frequency !== null;
  const setDisplay = (patch: Partial<DisplaySettings>) =>
    onProfile({ display: { ...display, ...patch } });
  const source = props.onChangeSubtitles && (
    <p className="subtitle-source">
      {t("watch.auto.chosen")} <strong>{props.subtitleName}</strong>{" "}
      <button type="button" className="quiet" onClick={props.onChangeSubtitles}>
        {t("watch.auto.change")}
      </button>
    </p>
  );
  return (
    <div className="player-bar">
      <ModePicker
        mode={modeState.mode}
        onChange={modeState.pick}
        notice={modeState.notice}
        onRetry={modeState.retry}
        t={t}
      />
      <button
        type="button"
        className="primary sync-button"
        aria-expanded={sheet === "sync"}
        aria-controls="sheet-sync"
        onClick={() => toggle("sync")}
      >
        {listening ? <span className="listening-dot" aria-hidden="true" /> : <Icon name="listen" />}
        {t("player.sync")}
      </button>
      <QuickRow
        running={clock.running}
        onToggleClock={manual(clock.toggle)}
        focus={p.focus}
        onToggleFocus={p.onToggleFocus}
        sheet={sheet}
        onSheet={toggle}
        t={t}
      />
      {p.focus && (
        <button type="button" className="quiet" onClick={p.focusControls.hide}>
          {t("player.hideControls")}
        </button>
      )}
      <Sheet
        name="sync"
        open={sheet === "sync"}
        title={t("player.syncTitle")}
        onClose={close}
        t={t}
      >
        {/* One source of film time: the microphone never fights the followed player. */}
        {!props.sourceLine && (
          <ListenPanel
            cues={track.cues}
            language={track.lang}
            onClock={clock.follow}
            clockNow={clock.now}
            manualSyncs={manualSyncs}
            onDiagnosticsOpen={p.focusControls.pin}
            {...(props.onHold ? { onHold: props.onHold } : {})}
            searchSlot={p.slot}
            textless={display.blind}
            onPhase={onPhase}
            t={t}
          />
        )}
        <h4>{t("player.hearTitle")}</h4>
        <SyncControls
          cues={track.cues}
          timeMs={clock.timeMs}
          t={t}
          onSync={manual(clock.syncTo)}
          onSeek={manual(clock.seek)}
          blind={display.blind}
        />
      </Sheet>
      <Sheet
        name="timing"
        open={sheet === "timing"}
        title={t("player.timing")}
        onClose={close}
        t={t}
      >
        <TimingControls onNudge={manual(clock.nudge)} t={t} />
      </Sheet>
      <Sheet name="size" open={sheet === "size"} title={t("player.size")} onClose={close} t={t}>
        <SizeControls
          display={props.profile.display}
          onChange={(changed) => onProfile({ display: changed })}
          t={t}
        />
      </Sheet>
      <Sheet name="more" open={sheet === "more"} title={t("player.more")} onClose={close} t={t}>
        <MoreContent
          track={track}
          profile={props.profile}
          display={display}
          onProfile={onProfile}
          canHighlight={frequency}
          hasNative={
            p.hasNative && (modeState.layers.nativeLine || display.subtitleMode === undefined)
          }
          source={source}
          recent={
            <RecentLines
              key={track.id}
              cues={track.cues}
              lang={track.lang}
              timeMs={clock.timeMs}
              t={t}
              isHard={frequency && display.highlight ? p.hard.isHard : undefined}
              pack={p.hard.pack}
              learnerLang={props.profile.nativeLang}
              onSave={p.save}
              defaultOpen={p.linked}
              blind={
                display.blind ? { revealed: blind.view.revealed, onAsked: blind.asked } : undefined
              }
            />
          }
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
          sourceLine={props.sourceLine}
          held={props.held ?? false}
          cuesRefused={props.cuesRefused ?? false}
          t={t}
        />
      </Sheet>
    </div>
  );
}

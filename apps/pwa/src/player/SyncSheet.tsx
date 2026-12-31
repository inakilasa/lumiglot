import type { Cue } from "@lumiglot/core";
import type { ReactNode } from "react";
import type { Translate } from "../i18n/i18n";
import { ListenPanel } from "../mic/ListenPanel";
import type { ListenPhase } from "../mic/mic-session";
import type { PlayerProps } from "./player-props";
import { opener, Sheet } from "./Sheet";
import { SyncControls } from "./SyncControls";
import { TimingControls } from "./TimingSheet";

interface Props {
  props: PlayerProps;
  cues: Cue[];
  language: string;
  open: boolean;
  onClose: () => void;
  manualSyncs: number;
  manual: <A extends unknown[]>(run: (...args: A) => void) => (...args: A) => void;
  onDiagnosticsOpen: (open: boolean) => void;
  slot: HTMLElement | null;
  textless: boolean;
  onPhase: (phase: ListenPhase) => void;
  onAttention: (attention: boolean) => void;
  t: Translate;
}

/** «Sync»: let the phone listen, say which line is on now (which folds the panel away), or nudge. */
export function SyncSheet(p: Props): ReactNode {
  const { props, t } = p;
  const { clock } = props;
  // Once the time is set by hand the job is done: fold the panel away, back to the film.
  const done =
    <A extends unknown[]>(run: (...args: A) => void) =>
    (...args: A) => {
      p.manual(run)(...args);
      p.onClose();
      opener("sync")?.focus();
    };
  return (
    <Sheet name="sync" open={p.open} title={t("player.syncTitle")} onClose={p.onClose} t={t}>
      {/* One source of film time: the microphone never fights the followed player. */}
      {!props.sourceLine && (
        <ListenPanel
          cues={p.cues}
          language={p.language}
          onClock={clock.follow}
          clockNow={clock.now}
          manualSyncs={p.manualSyncs}
          onDiagnosticsOpen={p.onDiagnosticsOpen}
          {...(props.onHold ? { onHold: props.onHold } : {})}
          searchSlot={p.slot}
          textless={p.textless}
          onPhase={p.onPhase}
          onAttention={p.onAttention}
          title="player.autoTitle"
          t={t}
        />
      )}
      <section className="by-hand" aria-labelledby="by-hand-title">
        <h4 id="by-hand-title">{t("player.hearTitle")}</h4>
        <SyncControls
          cues={p.cues}
          timeMs={clock.timeMs}
          t={t}
          onSync={done(clock.syncTo)}
          onSeek={done(clock.seek)}
          blind={p.textless}
        />
      </section>
      <section className="by-hand" aria-labelledby="timing-title">
        <h4 id="timing-title">{t("player.timing")}</h4>
        <TimingControls onNudge={p.manual(clock.nudge)} t={t} />
      </section>
    </Sheet>
  );
}

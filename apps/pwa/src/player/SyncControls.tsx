import type { Cue } from "@lumiglot/core";
import { lastStartedCueIndex } from "@lumiglot/subtitles";
import { type ReactNode, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { JumpToTime } from "./JumpToTime";

interface Props {
  cues: readonly Cue[];
  timeMs: number;
  t: Translate;
  onSync: (lineStartMs: number) => void;
  onSeek: (mediaMs: number) => void;
  /** Blind listening: the line text stays covered until the learner asks (M9-T2). */
  blind?: boolean;
}

const clampIndex = (index: number, length: number) => Math.min(Math.max(index, 0), length - 1);

/** "Tap when you hear this line" (pick which line) and jump to a time read off the TV. */
function SyncLines({ cues, timeMs, t, onSync, onSeek, top }: Props & { top?: ReactNode }) {
  const upcoming = clampIndex(lastStartedCueIndex(cues, timeMs) + 1, cues.length);
  // null = follow the upcoming line; a number = the line the user picked (stays put while time runs).
  const [selected, setSelected] = useState<number | null>(null);
  const index = selected ?? upcoming;
  const line = cues[index];

  const move = (delta: number) => setSelected(clampIndex(index + delta, cues.length));
  const sync = () => {
    if (!line) return;
    onSync(line.startMs);
    setSelected(null);
  };

  return (
    <div className="sync">
      {top}
      <p className="hint">{t("player.syncHelp")}</p>
      <div className="sync-line">
        <button
          type="button"
          aria-label={t("player.prevLine")}
          disabled={index <= 0}
          onClick={() => move(-1)}
        >
          ‹
        </button>
        <blockquote>{line?.text ?? "…"}</blockquote>
        <button
          type="button"
          aria-label={t("player.nextLine")}
          disabled={index >= cues.length - 1}
          onClick={() => move(1)}
        >
          ›
        </button>
      </div>
      <button type="button" className="primary" disabled={!line} onClick={sync}>
        {t("player.hearNow")}
      </button>
      <JumpToTime t={t} onSeek={onSeek} />
    </div>
  );
}

/** Blind listening: the line text stays covered until the learner asks; the choice is not kept across the switch. */
function BlindSync(props: Props) {
  const [uncovered, setUncovered] = useState(false);
  const { t, onSeek } = props;
  if (uncovered) {
    const top = (
      <button type="button" onClick={() => setUncovered(false)}>
        {t("blind.syncHide")}
      </button>
    );
    return <SyncLines {...props} top={top} />;
  }
  return (
    <div className="sync">
      <p className="hint">{t("blind.syncWhy")}</p>
      <button type="button" onClick={() => setUncovered(true)}>
        {t("blind.syncShow")}
      </button>
      <JumpToTime t={t} onSeek={onSeek} />
    </div>
  );
}

export function SyncControls(props: Props) {
  return props.blind ? <BlindSync {...props} /> : <SyncLines {...props} />;
}

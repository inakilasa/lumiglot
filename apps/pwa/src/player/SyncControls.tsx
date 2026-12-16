import { type Cue, parseJumpTime } from "@lumiglot/core";
import { lastStartedCueIndex } from "@lumiglot/subtitles";
import { useState } from "react";
import type { Translate } from "../i18n/i18n";

interface Props {
  cues: readonly Cue[];
  timeMs: number;
  t: Translate;
  onSync: (lineStartMs: number) => void;
  onSeek: (mediaMs: number) => void;
}

const clampIndex = (index: number, length: number) => Math.min(Math.max(index, 0), length - 1);

/** "Tap when you hear this line" (pick which line) and "jump to a time read off the TV". */
export function SyncControls({ cues, timeMs, t, onSync, onSeek }: Props) {
  const upcoming = clampIndex(lastStartedCueIndex(cues, timeMs) + 1, cues.length);
  // null = follow the upcoming line; a number = the line the user picked (stays put while time runs).
  const [selected, setSelected] = useState<number | null>(null);
  const [jump, setJump] = useState("");
  const [jumpInvalid, setJumpInvalid] = useState(false);
  const index = selected ?? upcoming;
  const line = cues[index];

  const move = (delta: number) => setSelected(clampIndex(index + delta, cues.length));
  const sync = () => {
    if (!line) return;
    onSync(line.startMs);
    setSelected(null);
  };
  const submitJump = (event: React.FormEvent) => {
    event.preventDefault();
    const ms = parseJumpTime(jump);
    setJumpInvalid(ms === null);
    if (ms === null) return;
    onSeek(ms);
    setJump("");
  };

  return (
    <div className="sync">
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
      <form className="actions" onSubmit={submitJump}>
        <label htmlFor="jump-time">{t("player.jumpLabel")}</label>
        <input
          id="jump-time"
          inputMode="numeric"
          size={8}
          placeholder="1:05:30"
          aria-invalid={jumpInvalid}
          aria-describedby="jump-help"
          value={jump}
          onChange={(e) => setJump(e.target.value)}
        />
        <button type="submit" disabled={jump.trim() === ""}>
          {t("player.jump")}
        </button>
      </form>
      <p
        id="jump-help"
        role={jumpInvalid ? "alert" : undefined}
        className={jumpInvalid ? "feedback error" : "hint"}
      >
        {t(jumpInvalid ? "player.jumpInvalid" : "player.jumpHelp")}
      </p>
    </div>
  );
}

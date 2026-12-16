import type { Cue } from "@lumiglot/core";
import type { Selection } from "@lumiglot/nlp";
import { linesAround, visibleLines } from "@lumiglot/subtitles";
import { type CSSProperties, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { CueLine } from "./CueLine";
import { type FrozenSelection, WordPanel } from "./WordPanel";

interface Props {
  cues: readonly Cue[];
  lang: string;
  timeMs: number;
  t: Translate;
  isHard?: ((word: string) => boolean) | undefined;
  showPrevious?: boolean;
  /** Multiplies the subtitle text size (1 = default). */
  fontScale?: number;
  onSave: (picked: Selection, cue: Cue) => Promise<void>;
}

/** First tap selects a word; a second tap extends it to a phrase (up to that word); a third starts over. */
function nextSelection(
  frozen: FrozenSelection | null,
  cueIndex: number,
  offset: number,
): FrozenSelection {
  if (!frozen || frozen.cueIndex !== cueIndex || frozen.anchor !== frozen.focus) {
    return { cueIndex, anchor: offset, focus: offset };
  }
  return { ...frozen, focus: offset };
}

/**
 * Simultaneous mode: previous line (dimmed) + current line (large). Tapping a word freezes
 * the lines on screen so it can be looked up or saved; the clock keeps following the film.
 */
export function SubtitleView({
  cues,
  lang,
  timeMs,
  t,
  isHard,
  showPrevious = true,
  fontScale = 1,
  onSave,
}: Props) {
  const [frozen, setFrozen] = useState<FrozenSelection | null>(null);
  const lines = useRef<HTMLDivElement>(null);
  const shown = frozen ? linesAround(cues, frozen.cueIndex, timeMs) : visibleLines(cues, timeMs);
  const current = cues[shown.current];
  const previous = cues[shown.previous];

  const resume = () => {
    setFrozen(null);
    lines.current?.focus();
  };

  return (
    <div
      className={frozen ? "subtitles frozen" : "subtitles"}
      style={{ "--subtitle-scale": fontScale } as CSSProperties}
    >
      {/* Not announced live: the film's own audio is the source; lines are for reading. */}
      <div className="lines" ref={lines} tabIndex={-1} aria-live="off">
        {showPrevious && previous && (
          <CueLine className="previous-line" text={previous.text} lang={lang} isHard={isHard} />
        )}
        <CueLine
          className="current-line"
          text={current?.text ?? ""}
          lang={lang}
          selected={frozen ? { from: frozen.anchor, to: frozen.focus } : null}
          isHard={isHard}
          onWord={(offset) => setFrozen((now) => nextSelection(now, shown.current, offset))}
        />
      </div>
      {frozen && current && (
        <WordPanel
          line={current.text}
          lang={lang}
          key={`${frozen.anchor}:${frozen.focus}`}
          selection={frozen}
          onSave={(picked) => onSave(picked, current)}
          onResume={resume}
          t={t}
        />
      )}
    </div>
  );
}

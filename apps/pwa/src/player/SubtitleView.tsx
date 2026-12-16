import type { Cue } from "@lumiglot/core";
import { linesAround, visibleLines } from "@lumiglot/subtitles";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { CueLine } from "./CueLine";

interface Props {
  cues: readonly Cue[];
  lang: string;
  timeMs: number;
  t: Translate;
  isHard?: ((word: string) => boolean) | undefined;
}

interface Frozen {
  cueIndex: number;
  offset: number;
  word: string;
}

/**
 * Simultaneous mode: previous line (dimmed) + current line (large). Tapping a word freezes
 * the lines on screen so it can be looked up; the clock keeps following the film meanwhile.
 */
export function SubtitleView({ cues, lang, timeMs, t, isHard }: Props) {
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const panelButton = useRef<HTMLButtonElement>(null);
  const lines = useRef<HTMLDivElement>(null);
  const shown = frozen ? linesAround(cues, frozen.cueIndex, timeMs) : visibleLines(cues, timeMs);
  const current = cues[shown.current];
  const previous = cues[shown.previous];

  useEffect(() => {
    if (frozen) panelButton.current?.focus();
  }, [frozen]);

  const resume = () => {
    setFrozen(null);
    lines.current?.focus();
  };

  return (
    <div className={frozen ? "subtitles frozen" : "subtitles"}>
      {/* Not announced live: the film's own audio is the source; lines are for reading. */}
      <div className="lines" ref={lines} tabIndex={-1} aria-live="off">
        {previous && (
          <CueLine className="previous-line" text={previous.text} lang={lang} isHard={isHard} />
        )}
        <CueLine
          className="current-line"
          text={current?.text ?? ""}
          lang={lang}
          selected={frozen?.offset ?? null}
          isHard={isHard}
          onWord={(offset, word) => setFrozen({ cueIndex: shown.current, offset, word })}
        />
      </div>
      {frozen && (
        <section className="word-panel" role="status" aria-label={t("player.wordPanel")}>
          <p className="word-title" lang={lang}>
            {frozen.word}
          </p>
          <p className="hint">{t("player.dictionarySoon")}</p>
          <button type="button" className="primary" ref={panelButton} onClick={resume}>
            {t("player.backToLive")}
          </button>
        </section>
      )}
    </div>
  );
}

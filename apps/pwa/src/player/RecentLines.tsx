import type { Cue } from "@lumiglot/core";
import type { LanguagePack, Selection } from "@lumiglot/nlp";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { CueLine } from "./CueLine";
import { lastStarted, linesUpTo } from "./recent-lines";
import { nextSelection } from "./SubtitleView";
import { useSettled } from "./useSettled";
import { type FrozenSelection, WordPanel } from "./WordPanel";

const SHOWN = 5;

interface Props {
  cues: readonly Cue[];
  lang: string;
  timeMs: number;
  t: Translate;
  marksIn?: ((line: string) => ReadonlySet<number>) | undefined;
  pack: LanguagePack | null;
  learnerLang: string;
  /** Saves with the cue the word was picked from (not the one on screen now). */
  onSave: (picked: Selection, cue: Cue) => Promise<void>;
  /** Open at first: when a screen follows the film the phone is mostly used for this. */
  defaultOpen: boolean;
  /** Blind listening: closed at first, never shows the line on now unless it was asked for. */
  blind?: { revealed: number | null; onAsked: (indices: readonly number[]) => void } | undefined;
}

/**
 * The last lines, so a word heard a moment ago is still reachable (M7c-T5b). Newest at the
 * bottom. Nothing moves under the finger: the list holds still while it is touched or a word
 * is picked, and catches up a few seconds later.
 */
export function RecentLines({
  cues,
  lang,
  timeMs,
  t,
  marksIn,
  pack,
  learnerLang,
  onSave,
  defaultOpen,
  blind,
}: Props) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? (defaultOpen && !blind);
  const [frozen, setFrozen] = useState<FrozenSelection | null>(null);
  const started = lastStarted(cues, timeMs);
  const live = blind && blind.revealed !== started ? started - 1 : started;
  const { shown: last, touch, release } = useSettled(live, frozen !== null);
  const lines = useMemo(() => linesUpTo(cues, last, SHOWN), [cues, last]);
  const panel = useRef<HTMLDivElement>(null);
  const onAsked = blind?.onAsked;
  useEffect(() => {
    if (open && onAsked) onAsked(lines.map((line) => line.index));
  }, [open, onAsked, lines]);
  const picked = frozen ? cues[frozen.cueIndex] : undefined;

  useEffect(() => {
    if (frozen) panel.current?.scrollIntoView?.({ block: "nearest" });
  }, [frozen]);

  return (
    <section
      className="recent-lines"
      aria-labelledby="recent-title"
      onPointerDownCapture={touch}
      onPointerUpCapture={release}
      onPointerCancelCapture={release}
    >
      <h3 id="recent-title">
        <button
          type="button"
          className="recent-toggle"
          aria-expanded={open}
          aria-controls={open ? "recent-list" : undefined}
          onClick={() => setChosen(!open)}
        >
          {t("player.recent.title")}
        </button>
      </h3>
      {open && (
        <div id="recent-list">
          {blind && <p className="hint">{t("blind.recentHidden")}</p>}
          {lines.length === 0 ? (
            <p className="hint">{t("player.recent.empty")}</p>
          ) : (
            <ol className="recent-list">
              {lines.map(({ cue, index }) => (
                <li key={cue.id}>
                  <CueLine
                    current={index === live}
                    className={index === live ? "recent-line recent-now" : "recent-line"}
                    text={cue.text}
                    lang={lang}
                    marksIn={marksIn}
                    selected={
                      frozen?.cueIndex === index ? { from: frozen.anchor, to: frozen.focus } : null
                    }
                    onWord={(offset) => setFrozen((now) => nextSelection(now, index, offset))}
                  />
                </li>
              ))}
            </ol>
          )}
          <div ref={panel}>
            {frozen && picked && (
              <WordPanel
                line={picked.text}
                lang={lang}
                key={`${frozen.cueIndex}:${frozen.anchor}:${frozen.focus}`}
                selection={frozen}
                pack={pack}
                nativeLang={learnerLang}
                onSave={(chosen) => onSave(chosen, picked)}
                onResume={() => setFrozen(null)}
                t={t}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

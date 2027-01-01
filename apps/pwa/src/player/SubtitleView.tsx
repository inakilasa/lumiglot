import type { Cue } from "@lumiglot/core";
import type { AutoNativeMode, LanguagePack, Selection } from "@lumiglot/nlp";
import { linesAround, visibleLines } from "@lumiglot/subtitles";
import { type CSSProperties, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { BlindHide, BlindPlaceholder, type BlindView } from "./BlindControls";
import { CueLine } from "./CueLine";
import type { NativeMode } from "./DisplayPrefs";
import { NativeLine } from "./NativeLine";
import { type FrozenSelection, WordPanel } from "./WordPanel";

interface Props {
  cues: readonly Cue[];
  lang: string;
  timeMs: number;
  t: Translate;
  marksIn?: ((line: string) => ReadonlySet<number>) | undefined;
  showPrevious?: boolean;
  /** Multiplies the subtitle text size (1 = default). */
  fontScale?: number;
  /** Aligned native-language line for each cue id (see `nativeByCue`); empty = none. */
  native?: ReadonlyMap<string, string>;
  /** Language of the native text, for screen readers. */
  nativeLang?: string;
  nativeMode?: NativeMode;
  /** Mode for a cue when `nativeMode` is "auto" (see `autoNativeMode`); absent = always shown. */
  autoMode?: (cue: Cue) => AutoNativeMode;
  /** Language pack for dictionary lookups; null while loading. */
  pack?: LanguagePack | null;
  /** Learner's native language (dictionary glosses). */
  learnerLang?: string;
  /** Absent = look-up only (a screen that is not the phone cannot save). */
  onSave?: ((picked: Selection, cue: Cue) => Promise<void>) | undefined;
  /** Blind listening: the line is a placeholder until asked (M9-T2). Absent = normal. */
  blind?: BlindView | undefined;
}

/** First tap selects a word; a second tap extends it to a phrase (up to that word); a third starts over. */
export function nextSelection(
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
  marksIn,
  showPrevious = true,
  fontScale = 1,
  native,
  nativeLang = "und",
  nativeMode = "always",
  autoMode,
  pack = null,
  learnerLang = "und",
  onSave,
  blind,
}: Props) {
  const [frozen, setFrozen] = useState<FrozenSelection | null>(null);
  const lines = useRef<HTMLDivElement>(null);
  // A picked word keeps its line on screen even after a blind reveal has run out.
  const covered = blind !== undefined && !frozen && blind.revealed === null;
  const shown = frozen
    ? linesAround(cues, frozen.cueIndex, timeMs)
    : blind && blind.revealed !== null
      ? linesAround(cues, blind.revealed, timeMs)
      : visibleLines(cues, timeMs);
  const current = covered ? undefined : cues[shown.current];
  const previous = blind ? undefined : cues[shown.previous];
  const nativeText = current ? native?.get(current.id) : undefined;
  const lineMode =
    nativeMode === "auto" ? (current && autoMode ? autoMode(current) : "always") : nativeMode;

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
          <CueLine className="previous-line" text={previous.text} lang={lang} marksIn={marksIn} />
        )}
        {covered && <BlindPlaceholder blind={blind} t={t} />}
        <CueLine
          className="current-line"
          text={current?.text ?? ""}
          lang={lang}
          selected={frozen ? { from: frozen.anchor, to: frozen.focus } : null}
          marksIn={marksIn}
          onWord={(offset) => setFrozen((now) => nextSelection(now, shown.current, offset))}
          hidden={covered}
        />
        {current && nativeText && lineMode !== "off" && (
          <NativeLine key={current.id} text={nativeText} lang={nativeLang} mode={lineMode} t={t} />
        )}
        {blind && !covered && !frozen && <BlindHide onHide={blind.onHide} t={t} />}
      </div>
      {frozen && current && (
        <WordPanel
          line={current.text}
          lang={lang}
          key={`${frozen.anchor}:${frozen.focus}`}
          selection={frozen}
          pack={pack}
          nativeLang={learnerLang}
          onSave={onSave ? (picked) => onSave(picked, current) : undefined}
          onResume={resume}
          t={t}
        />
      )}
    </div>
  );
}

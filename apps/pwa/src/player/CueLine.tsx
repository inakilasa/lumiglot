import { segmentLine } from "@lumiglot/nlp";
import { useMemo } from "react";

interface Props {
  text: string;
  lang: string;
  className: string;
  /** Offsets of the first and last selected words (either order), when frozen. */
  selected?: { from: number; to: number } | null;
  onWord?: (offset: number) => void;
  /** Words to highlight as above the learner's level. */
  isHard?: ((word: string) => boolean) | undefined;
}

/** One subtitle line; words become buttons when `onWord` is given. Text only, never HTML. */
export function CueLine({ text, lang, className, selected = null, onWord, isHard }: Props) {
  const segments = useMemo(() => segmentLine(text, lang), [text, lang]);
  const isSelected = (offset: number) =>
    selected !== null &&
    offset >= Math.min(selected.from, selected.to) &&
    offset <= Math.max(selected.from, selected.to);
  return (
    <p className={className} lang={lang}>
      {segments.map((segment) =>
        segment.isWord && onWord ? (
          <button
            key={segment.index}
            type="button"
            className={isHard?.(segment.text) ? "word hard" : "word"}
            aria-pressed={isSelected(segment.index)}
            onClick={() => onWord(segment.index)}
          >
            {segment.text}
          </button>
        ) : (
          <span
            key={segment.index}
            className={segment.isWord && isHard?.(segment.text) ? "hard" : undefined}
          >
            {segment.text}
          </span>
        ),
      )}
    </p>
  );
}

import { segmentLine } from "@lumiglot/nlp";
import { useMemo } from "react";

interface Props {
  text: string;
  lang: string;
  className: string;
  /** Offset of the highlighted word, when frozen on one. */
  selected?: number | null;
  onWord?: (offset: number, word: string) => void;
  /** Words to highlight as above the learner's level. */
  isHard?: ((word: string) => boolean) | undefined;
}

/** One subtitle line; words become buttons when `onWord` is given. Text only, never HTML. */
export function CueLine({ text, lang, className, selected = null, onWord, isHard }: Props) {
  const segments = useMemo(() => segmentLine(text, lang), [text, lang]);
  return (
    <p className={className} lang={lang}>
      {segments.map((segment) =>
        segment.isWord && onWord ? (
          <button
            key={segment.index}
            type="button"
            className={isHard?.(segment.text) ? "word hard" : "word"}
            aria-pressed={selected === segment.index}
            onClick={() => onWord(segment.index, segment.text)}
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

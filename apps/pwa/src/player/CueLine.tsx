import { segmentLine } from "@lumiglot/nlp";
import { type ReactNode, useMemo } from "react";

interface Props {
  text: string;
  lang: string;
  className: string;
  /** Marks the line that is on now (not by colour alone). */
  current?: boolean;
  /** Offsets of the first and last selected words (either order), when frozen. */
  selected?: { from: number; to: number } | null;
  onWord?: (offset: number) => void;
  /** Where the words to highlight start: above the learner's level, or an expression to learn. */
  marksIn?: ((line: string) => ReadonlySet<number>) | undefined;
  /** Keeps the line's place but renders nothing (blind listening). */
  hidden?: boolean;
}

/** One subtitle line; words become buttons when `onWord` is given. Text only, never HTML. */
export function CueLine({
  text,
  lang,
  className,
  current,
  selected = null,
  onWord,
  marksIn,
  hidden = false,
}: Props) {
  const segments = useMemo(() => segmentLine(text, lang), [text, lang]);
  const marked = useMemo(() => marksIn?.(text), [marksIn, text]);
  const isSelected = (offset: number) =>
    selected !== null &&
    offset >= Math.min(selected.from, selected.to) &&
    offset <= Math.max(selected.from, selected.to);
  if (hidden) return null;
  return (
    <p className={className} lang={lang} aria-current={current ? "true" : undefined}>
      {glueTrailingPunctuation(
        segments,
        segments.map((segment) =>
          segment.isWord && onWord ? (
            <button
              key={segment.index}
              type="button"
              className={marked?.has(segment.index) ? "word hard" : "word"}
              aria-pressed={isSelected(segment.index)}
              onClick={() => onWord(segment.index)}
            >
              {segment.text}
            </button>
          ) : (
            <span key={segment.index} className={marked?.has(segment.index) ? "hard" : undefined}>
              {segment.text}
            </span>
          ),
        ),
      )}
    </p>
  );
}

/** A word and the punctuation stuck to it never split across lines ("fois" then "." alone). */
function glueTrailingPunctuation(
  segments: readonly { isWord: boolean; text: string; index: number }[],
  nodes: ReactNode[],
): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const next = segments[i + 1];
    const stuck = next && !next.isWord ? /^\S+/.exec(next.text)?.[0] : undefined;
    if (!segments[i]?.isWord || !next || !stuck) {
      out.push(nodes[i]);
      continue;
    }
    out.push(
      <span className="nobreak" key={`g${segments[i]?.index}`}>
        {nodes[i]}
        {stuck}
      </span>,
    );
    const rest = next.text.slice(stuck.length);
    if (rest) out.push(<span key={`r${next.index}`}>{rest}</span>);
    i++;
  }
  return out;
}

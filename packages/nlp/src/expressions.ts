// What the expressions of a line mean for a learner: which to propose, and where they are written.
import { CEFR_RANK_CUTOFF, type CefrLevel } from "./frequency";
import type { LanguagePack, Mwe } from "./pack";
import { segmentLine } from "./segment";
import type { Token } from "./token";

/**
 * Whether to propose an expression to a learner at `level`. Its words say nothing ("give up" is
 * two easy ones), so it has a level of its own; those of the learner's own level are included,
 * because expressions are learnt later than words.
 */
export function isExpressionToLearn(mwe: Pick<Mwe, "level">, level: CefrLevel): boolean {
  return mwe.level !== undefined && CEFR_RANK_CUTOFF[mwe.level] >= CEFR_RANK_CUTOFF[level];
}

/** The piece of `line` an expression takes, as written and on one line. */
export function expressionText(line: string, tokens: readonly Token[], mwe: Mwe): string {
  const first = tokens[mwe.start];
  const last = tokens[mwe.end - 1];
  if (!first || !last) return mwe.canonical;
  return line.slice(first.index, last.index + last.text.length).replace(/\s+/g, " ");
}

/** The expression the word at `offset` belongs to, as written in `line`; null if none. */
export function expressionAt(line: string, offset: number, pack: LanguagePack): string | null {
  const tokens = pack.tokenize(line);
  const mwe = pack.findMwes(tokens).find((m) => m.parts.some((p) => tokens[p]?.index === offset));
  return mwe ? expressionText(line, tokens, mwe) : null;
}

/**
 * Where the words to mark start in `line` (UTF-16 offsets, as in `segmentLine`): the hard ones and
 * those of every expression to learn, without the object in the middle.
 */
export function offsetsToMark(
  line: string,
  pack: LanguagePack,
  isHard: (word: string) => boolean,
  level: CefrLevel,
): ReadonlySet<number> {
  const words = segmentLine(line, pack.iso).filter((segment) => segment.isWord);
  const marked = new Set(words.filter((word) => isHard(word.text)).map((word) => word.index));
  const tokens = pack.tokenize(line);
  for (const mwe of pack.findMwes(tokens)) {
    if (!isExpressionToLearn(mwe, level)) continue;
    for (const part of mwe.parts) {
      // A pack may split a word further than the line does ("l'homme").
      const at = tokens[part]?.index ?? -1;
      const word = words.find(({ index, text }) => index <= at && at < index + text.length);
      if (word) marked.add(word.index);
    }
  }
  return marked;
}

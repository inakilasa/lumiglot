// Turns an expression as its list writes it into what to look for in a line.
import { splitProclitic } from "./clitics";
import { isInfinitive, type LemmaTableIt, lemmatizeIt, readJoined } from "./lemma";
import type { ExpressionIt } from "./mwe-list";
import { tokenizeIt } from "./tokenize";

export type Element =
  /** `isFlexible`: any form of the same word will do. `isParticle`: "andare SU" is not "va SUL". */
  | { kind: "word"; normal: string; lemma: string; isFlexible: boolean; isParticle: boolean }
  | { kind: "gap" }
  /** A verb that must follow, but is no part of the expression. */
  | { kind: "verb-ahead" };

export interface Pattern {
  expression: ExpressionIt;
  /** The verb it starts with and the pronouns it cannot do without; undefined for fixed words. */
  verb: { lemma: string; clitics: readonly string[]; isNegative: boolean } | undefined;
  /** What follows the verb, or every word of a fixed expression. */
  rest: readonly Element[];
  /** Words it needs: longer expressions win overlaps. */
  weight: number;
}

const MIN_FLEXIBLE = 4;

function toElements(
  text: string,
  table: LemmaTableIt,
  isVerbal: boolean,
  isParticle = false,
): Element[] {
  return text.split(/ (?=[…~])|(?<=[…~]) /).flatMap((piece): Element[] => {
    if (piece === "…") return [{ kind: "gap" }];
    if (piece === "~") return [{ kind: "verb-ahead" }];
    return tokenizeIt(piece).map((token) => {
      const lemma =
        readJoined(token.normal, table)?.verb ?? lemmatizeIt(token.normal, table, () => true);
      const isFlexible = isVerbal && token.normal.length >= MIN_FLEXIBLE;
      return { kind: "word", normal: token.normal, lemma, isFlexible, isParticle };
    });
  });
}

export function toPattern(expression: ExpressionIt, table: LemmaTableIt): Pattern {
  const [first = "", ...others] = expression.pattern.split(" ");
  const isNegative = first === "non" && isVerb(others[0] ?? "", table);
  const head = isNegative ? (others.shift() ?? "") : first;
  if (!isVerb(head, table)) {
    const rest = toElements(expression.pattern, table, false);
    // "non … mai" only frames what it is around: anything else wins over it.
    const weight = first === "non" && others[0] === "…" ? 0 : count(rest);
    return { expression, verb: undefined, rest, weight };
  }
  const joined = table.lemmas.has(head) ? undefined : readJoined(head, table);
  const clitics = joined?.clitics ?? [];
  const rest = toElements(others.join(" "), table, true, expression.kind === "phrasal-verb");
  return {
    expression,
    verb: { lemma: joined?.verb ?? head, clitics: clitics.flatMap(splitProclitic), isNegative },
    rest,
    weight: 1 + clitics.length + count(rest) + Number(isNegative),
  };
}

const count = (elements: readonly Element[]) => elements.filter((e) => e.kind === "word").length;

function isVerb(word: string, table: LemmaTableIt): boolean {
  if (isInfinitive(word)) return table.lemmas.has(word);
  const joined = readJoined(word, table);
  return joined !== undefined && joined.host === joined.verb;
}

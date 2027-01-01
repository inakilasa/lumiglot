// Turns an expression as its list writes it into what to look for in a line.
import type { FormTable, ListedExpression } from "../form-table";
import { isInfinitive, lemmatizeEs, readJoined } from "./lemma";
import { tokenizeEs } from "./tokenize";

export type Element =
  /** `isFlexible`: any form of the same word will do. */
  | { kind: "word"; normal: string; lemma: string; isFlexible: boolean }
  | { kind: "gap" }
  /** An infinitive or a gerund that must follow, but is no part of the expression. */
  | { kind: "verb-ahead"; isGerund: boolean };

export interface Pattern {
  expression: ListedExpression;
  /** The verb it starts with and the pronouns it cannot do without; undefined for fixed words. */
  verb: { lemma: string; clitics: readonly string[]; isNegative: boolean } | undefined;
  /** What follows the verb, or every word of a fixed expression. */
  rest: readonly Element[];
  /** Words it needs: longer expressions win overlaps. */
  weight: number;
}

const MIN_FLEXIBLE = 4;

function toElements(text: string, table: FormTable, isVerbal: boolean): Element[] {
  return text.split(/ (?=[…~])|(?<=…) /).flatMap((piece): Element[] => {
    if (piece === "…") return [{ kind: "gap" }];
    if (piece.startsWith("~")) return [{ kind: "verb-ahead", isGerund: piece === "~ndo" }];
    return tokenizeEs(piece).map(({ normal }) => ({
      kind: "word",
      normal,
      lemma: lemmatizeEs(normal, table, () => false),
      isFlexible: isVerbal && normal.length >= MIN_FLEXIBLE,
    }));
  });
}

const count = (elements: readonly Element[]) => elements.filter((e) => e.kind === "word").length;

/** "meter", "irse", "arreglárselas": a dictionary form, with or without pronouns. */
function readHead(word: string, table: FormTable) {
  if (isInfinitive(word) && table.lemmas.has(word)) return { lemma: word, clitics: [] };
  const joined = readJoined(word, table);
  return joined && joined.host === joined.verb
    ? { lemma: joined.verb, clitics: joined.clitics }
    : undefined;
}

export function toPattern(expression: ListedExpression, table: FormTable): Pattern {
  const [first = "", ...others] = expression.pattern.split(" ");
  const isNegative = first === "no" && readHead(others[0] ?? "", table) !== undefined;
  const verb = readHead(isNegative ? (others.shift() ?? "") : first, table);
  if (verb === undefined) {
    const rest = toElements(expression.pattern, table, false);
    // "no … nunca" only frames what it is around: anything else wins over it.
    const weight = first === "no" && others[0] === "…" ? 0 : count(rest);
    return { expression, verb: undefined, rest, weight };
  }
  const rest = toElements(others.join(" "), table, true);
  const weight = 1 + verb.clitics.length + count(rest) + Number(isNegative);
  return { expression, verb: { ...verb, isNegative }, rest, weight };
}

// Italian multi-word expression finder: fixed phrases as they are written, and verbs in any form
// with the pronouns that make them mean something else ("farcela", "me ne sono andato").
import type { Mwe } from "../pack";
import type { Token } from "../token";
import { isProclitic } from "./clitics";
import { isInfinitive, type LemmaTableIt } from "./lemma";
import { type Element, type Pattern, toPattern } from "./mwe-pattern";
import {
  ADVERBS,
  type CliticAt,
  isReflexive,
  type LineIt,
  type VerbGroup,
  verbAt,
  verbGroupAt,
} from "./verb-group";

const MAX_GAP = 3;
const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
/** "ho TANTA paura", "non hai NEANCHE idea": what fits between the words of an expression. */
const FILLERS = words(
  `io tu lui lei noi voi loro così molto molta tanto tanta troppo troppa poco poca abbastanza un po'
   una mio mia miei mie tuo tua tuoi tue suo sua suoi sue certo certa gran grande bel bella`,
);
const GAP_STOPPERS = words("che chi e ma o se quando perché dove non né come però mentre");
const POSSESSIVES = words("mio tuo suo nostro vostro loro proprio");
const ONESELF = words("sé me te noi voi se");
/** The same preposition, alone, cut or joined to an article. */
const PREPOSITIONS: Readonly<Record<string, RegExp>> = {
  di: /^(?:di|d'|de(?:l|ll[oae']|i|gli))$/,
  a: /^(?:a|ad|a(?:l|ll[oae']|i|gli))$/,
  da: /^(?:da|da(?:l|ll[oae']|i|gli))$/,
  in: /^(?:in|ne(?:l|ll[oae']|i|gli))$/,
  su: /^(?:su|su(?:l|ll[oae']|i|gli))$/,
  con: /^(?:con|col|coi)$/,
  per: /^per$/,
};
/** "ci VUOLE parlare", "ci STA guardando": here the verb only helps the next one. */
const HELPING: ReadonlySet<string> = words(
  "volere stare fare potere lasciare dovere andare venire sapere",
);
/** "chi se ne frega": nobody in the line is the one who does it. */
const ANY_PERSON = words("fregare importare strafregare sbattere");

/** Patterns by the lemma of their verb or, if fixed, by their first word. */
export interface MweIndexIt {
  verbs: ReadonlyMap<string, readonly Pattern[]>;
  fixed: ReadonlyMap<string, readonly Pattern[]>;
}

export function buildMweIndexIt(table: LemmaTableIt): MweIndexIt {
  const verbs = new Map<string, Pattern[]>();
  const fixed = new Map<string, Pattern[]>();
  for (const expression of table.expressions) {
    const pattern = toPattern(expression, table);
    const first = pattern.rest[0];
    const index = pattern.verb ? verbs : fixed;
    const key = pattern.verb?.lemma ?? (first?.kind === "word" ? first.normal : "");
    const same = index.get(key);
    if (same) same.push(pattern);
    else index.set(key, [pattern]);
  }
  return { verbs, fixed };
}

/** "volere DIRE" is not in "volevo DIRTELO". */
const isJoined = (word: string, verb: string) =>
  isInfinitive(verb) && /r(?:[mtscv][ie]|gli|l[oaie]|ne)/.test(word.slice(-5));

function isWordAt(
  el: Extract<Element, { kind: "word" }>,
  line: LineIt,
  i: number,
  isLast: boolean,
) {
  const normal = line.tokens[i]?.normal;
  const lemma = line.lemmas[i] ?? "";
  if (normal === undefined) return false;
  if (normal === el.normal) return true;
  if (el.isFlexible && lemma === el.lemma)
    return isJoined(normal, lemma) === isJoined(el.normal, el.lemma);
  if (POSSESSIVES.has(el.lemma) && el.normal !== "loro")
    return POSSESSIVES.has(lemma) && normal.at(-1) === el.normal.at(-1);
  if (el.normal === "sé") return ONESELF.has(normal);
  return isLast && !el.isParticle && PREPOSITIONS[el.normal]?.test(normal) === true;
}

const isVerbAhead = (line: LineIt, i: number) => {
  const word = line.tokens[i]?.normal ?? "";
  const lemma = line.lemmas[i] ?? "";
  return (
    isInfinitive(lemma) &&
    /(?:[aei]re?|rre|r(?:mi|ti|si|ci|vi|l[oaie]|ne|gli|[mtscv]e(?:l[oaie]|ne)))$/.test(word)
  );
};

/** Where the next word may be: here, or after the words an expression lets in. */
function starts(line: LineIt, from: number, isGap: boolean, hasVerb: boolean): number[] {
  const out = [from];
  for (let i = from; out.length <= MAX_GAP; i++) {
    const normal = line.tokens[i]?.normal;
    if (normal === undefined || (i > from && line.tokens[i]?.afterPunctuation)) break;
    const fits = isGap
      ? !GAP_STOPPERS.has(normal)
      : hasVerb && (ADVERBS.has(normal) || FILLERS.has(normal) || isProclitic(normal));
    if (!fits) break;
    out.push(i + 1);
  }
  return out;
}

/** Tokens of the shortest match of `elements` from token `i`, or undefined. */
function matchFrom(
  elements: readonly Element[],
  line: LineIt,
  i: number,
  hasVerb: boolean,
): number[] | undefined {
  const isGap = elements[0]?.kind === "gap";
  const [el, ...rest] = isGap ? elements.slice(1) : elements;
  if (el === undefined) return [];
  for (const at of starts(line, i, isGap, hasVerb)) {
    if (el.kind === "verb-ahead") {
      if (isVerbAhead(line, at)) return [];
      continue;
    }
    if (el.kind !== "word" || !isWordAt(el, line, at, rest.length === 0)) continue;
    const tail = matchFrom(rest, line, at + 1, hasVerb);
    if (tail !== undefined) return [at, ...tail];
  }
  return undefined;
}

/** The pronouns of the line that are those of the pattern; undefined if one is missing. */
function findClitics(pattern: Pattern, group: VerbGroup): CliticAt[] | undefined {
  const verb = pattern.verb;
  const out: CliticAt[] = [];
  for (const wanted of verb?.clitics ?? []) {
    const found = group.clitics.find((c) => {
      if (out.includes(c)) return false;
      if (wanted === "si" && verb)
        return ANY_PERSON.has(verb.lemma)
          ? /^(?:[mts]i|[cv]i)$/.test(c.clitic)
          : isReflexive(c.clitic, group, verb.lemma);
      return c.clitic === wanted || (c.clitic === "l'" && /^l[oa]$/.test(wanted));
    });
    if (found === undefined) return undefined;
    out.push(found);
  }
  return out;
}

/** "va bene" as written says more than "andare bene". */
type Candidate = Mwe & { weight: number; isFixed: boolean };

/** "CI vuole bene", "CI tiene per mano", "CE LA mettiamo in borsa": here "ci" is "us" or "there". */
const OTHER_CI: Readonly<Partial<Record<string, RegExp>>> = {
  volere: /^(?:bene|male)$/,
  tenere: /^(?:per|in|sotto|lontan[oie]|fuori|svegli|insieme)$/,
  mettere: /^(?:a|al|alla|in|nel|nella|sul|sulla|d')$/,
};
function isPlainCi({ verb, rest }: Pattern, group: VerbGroup, next: string): boolean {
  if (verb === undefined || rest.length > 0 || verb.clitics.join() !== "ci") return false;
  if (group.clitics.some((c) => /^(?:l[oaie]|l')$/.test(c.clitic))) return true;
  return Object.hasOwn(OTHER_CI, verb.lemma) && OTHER_CI[verb.lemma]?.test(next) === true;
}

function verbCandidate(pattern: Pattern, line: LineIt, head: number, group: VerbGroup) {
  const { verb, rest } = pattern;
  if (verb === undefined || (verb.isNegative && !group.isNegative)) return undefined;
  const clitics = findClitics(pattern, group);
  if (clitics === undefined) return undefined;
  const next = line.tokens[head + 1];
  const isHelper =
    rest.length === 0 &&
    HELPING.has(verb.lemma) &&
    next?.afterPunctuation !== true &&
    (isVerbAhead(line, head + 1) || /[ae]ndo$/.test(next?.normal ?? ""));
  if (isHelper || isPlainCi(pattern, group, next?.normal ?? "")) return undefined;
  const tail = matchFrom(rest, line, head + 1, true);
  return (
    tail && [...new Set([...clitics.map((c) => c.token), head, ...tail])].sort((a, b) => a - b)
  );
}

function candidatesAt(index: MweIndexIt, line: LineIt, i: number): Candidate[] {
  const verbal = index.verbs.get(verbAt(line, i) ?? "") ?? [];
  const group = verbal.length > 0 ? verbGroupAt(line, i) : undefined;
  const found = [
    ...verbal.map((p) => [p, group && verbCandidate(p, line, i, group)] as const),
    ...(index.fixed.get(line.tokens[i]?.normal ?? "") ?? []).map(
      (p) => [p, matchFrom(p.rest, line, i, false)] as const,
    ),
  ];
  return found.flatMap(([{ expression, weight, verb }, parts]) => {
    if (parts === undefined || parts.length === 0) return [];
    const start = parts[0] as number;
    const end = (parts.at(-1) as number) + 1;
    if (line.tokens.slice(start + 1, end).some((t) => t.afterPunctuation === true)) return [];
    const { canonical, level, kind: category } = expression;
    return [{ start, end, canonical, category, level, parts, weight, isFixed: verb === undefined }];
  });
}

/** Non-overlapping expressions of a line, longest first on overlap, returned in line order. */
export function findMwesIt(
  index: MweIndexIt,
  tokens: readonly Token[],
  lemmas: readonly string[],
  table: LemmaTableIt,
): Mwe[] {
  const line = { tokens, lemmas, table };
  const ranked = tokens
    .flatMap((_, i) => candidatesAt(index, line, i))
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        b.end - b.start - (a.end - a.start) ||
        Number(b.isFixed) - Number(a.isFixed) ||
        a.start - b.start,
    );
  const taken: Mwe[] = [];
  for (const { weight: _weight, isFixed: _isFixed, ...mwe } of ranked) {
    if (taken.every((t) => mwe.end <= t.start || mwe.start >= t.end)) taken.push(mwe);
  }
  return taken.sort((a, b) => a.start - b.start);
}

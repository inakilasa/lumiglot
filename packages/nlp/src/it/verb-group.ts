// The verb of a line with what goes around it in Italian: its pronouns, which stand before the
// auxiliary or joined to a verb ("non ce la posso fare", "devo andarmene"), and who they refer to.
import type { Token } from "../token";
import { isProclitic, splitProclitic } from "./clitics";
import { isInfinitive, type LemmaTableIt, readJoined } from "./lemma";
import { personsOf } from "./person";

export interface LineIt {
  tokens: readonly Token[];
  lemmas: readonly string[];
  table: LemmaTableIt;
}

/** A pronoun of a verb: its plain form and the token it is written in. */
export interface CliticAt {
  clitic: string;
  token: number;
}

const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
/** Small words Italian lets in between the parts of a verb or of an expression. */
export const ADVERBS = words(
  `non più mai già ancora proprio mica sempre davvero veramente anche pure solo quasi appena poi
   ormai forse tutto bene subito sicuramente assolutamente completamente nemmeno neanche magari`,
);
/** Verbs that share their pronouns with the one after them: "me ne DEVO andare". */
const HELPERS = words(
  `essere avere stare potere volere dovere sapere andare venire cominciare iniziare continuare
   riuscire provare cercare finire smettere`,
);
const LINKS = words("a ad di per");
const TONIC = words("me te se ce ve");
const MAX_STEPS = 6;
const MAX_CLITICS = 4;

const normalAt = (line: LineIt, i: number) => line.tokens[i]?.normal ?? "";
/** The verb at `i`, in any of its usual readings. */
export function verbAt(line: LineIt, i: number): string | undefined {
  return [line.lemmas[i], line.table.second.get(normalAt(line, i))].find(
    (lemma) => lemma !== undefined && isInfinitive(lemma),
  );
}
const startsClause = (line: LineIt, i: number) =>
  i <= 0 || line.tokens[i]?.afterPunctuation === true;
const AFTER_ORDER_WORD = words(
  "e ma dai su ora adesso allora oh ehi per prego tu forza poi dunque no",
);

/** "Alzati!" is an order; "si sono alzati", a participle. */
function isOrder(line: LineIt, i: number): boolean {
  return startsClause(line, i) || AFTER_ORDER_WORD.has(normalAt(line, i - 1));
}

/** Pronouns joined to the end of the verb at `i`. */
function joinedAt(line: LineIt, i: number): { clitics: CliticAt[]; host: string } | undefined {
  const verb = verbAt(line, i);
  const normal = normalAt(line, i);
  if (verb === undefined || normal === verb) return undefined;
  const read = readJoined(normal, line.table);
  if (read?.verb !== verb) return undefined;
  if (/[aiu]ti$/.test(normal) && !isOrder(line, i)) return undefined;
  return { host: read.host, clitics: read.clitics.map((clitic) => ({ clitic, token: i })) };
}

/** The run of pronouns that ends at token `last`. */
function clusterAt(line: LineIt, last: number): CliticAt[] {
  // "parla di me", "dimmi se viene": alone, these are no pronouns of the verb.
  if (TONIC.has(normalAt(line, last))) return [];
  const out: CliticAt[] = [];
  for (let i = last; i >= 0 && last - i < MAX_CLITICS && isProclitic(normalAt(line, i)); i--) {
    out.unshift(...splitProclitic(normalAt(line, i)).map((clitic) => ({ clitic, token: i })));
    if (startsClause(line, i)) break;
  }
  return out;
}

export interface VerbGroup {
  clitics: readonly CliticAt[];
  /** The verb that says who: the auxiliary, if there is one. Undefined for a bare infinitive. */
  finite: string | undefined;
  /** An order with its pronoun joined: "alzati". */
  isJoinedOrder: boolean;
  isNegative: boolean;
}

const isFiniteForm = (word: string) =>
  !/(?:[aei]r|re|ndo)$/.test(word) && !/^(?:stat|potut|dovut|volut|sapu)/.test(word);

/** What belongs to the verb at token `head`: looks to its left over adverbs and helper verbs. */
export function verbGroupAt(line: LineIt, head: number): VerbGroup {
  const joined = joinedAt(line, head);
  const clitics = [...(joined?.clitics ?? [])];
  const own = joined?.host ?? normalAt(line, head);
  let finite = isFiniteForm(own) ? own : undefined;
  let isNegative = false;
  let at = head;
  for (let step = 0; step < MAX_STEPS && !startsClause(line, at); step++) {
    const left = at - 1;
    const normal = normalAt(line, left);
    const isLink = LINKS.has(normal) && left > 0 && HELPERS.has(verbAt(line, left - 1) ?? "");
    if (isProclitic(normal)) {
      const cluster = clusterAt(line, left);
      clitics.unshift(...cluster);
      const first = cluster[0]?.token;
      isNegative ||= first !== undefined && normalAt(line, first - 1) === "non";
      break;
    }
    if (normal === "non") isNegative = true;
    else if (HELPERS.has(verbAt(line, left) ?? "")) {
      const helper = joinedAt(line, left);
      clitics.unshift(...(helper?.clitics ?? []));
      if (isFiniteForm(helper?.host ?? normal)) finite = helper?.host ?? normal;
    } else if (!isLink && !ADVERBS.has(normal)) break;
    at = left;
  }
  const isJoinedOrder = joined !== undefined && isFiniteForm(joined.host);
  return { clitics, finite, isJoinedOrder, isNegative };
}

/** Verbs that only exist with their pronoun: "pentirsi" needs no more proof than "per pentirti". */
const ALWAYS_REFLEXIVE = words(
  `accorgere arrabbiare arrendere pentire vergognare fidare suicidare ribellare lamentare impicciare
   accomodare sbrigare ammalare laureare innamorare addormentare incazzare incavolare`,
);
const PERSON: Readonly<Record<string, string>> = { mi: "1s", ti: "2s", ci: "1p", vi: "2p" };

/** Whether `clitic` is the verb's own subject: "mi alzo", not "mi chiama" or "ti chiamo". */
export function isReflexive(clitic: string, group: VerbGroup, verb: string): boolean {
  if (clitic === "si") return true;
  const person = PERSON[clitic];
  if (person === undefined) return false;
  if (group.isJoinedOrder && group.finite !== undefined) {
    if (person === "2s") return !/(?:iamo|ate|ete|ite)$/.test(group.finite);
    return person === "2p"
      ? /(?:ate|ete|ite)$/.test(group.finite)
      : person === "1p" && /iamo$/.test(group.finite);
  }
  if (group.finite !== undefined) return personsOf(group.finite, verb).has(person);
  if (ALWAYS_REFLEXIVE.has(verb) || group.clitics.length > 1) return true;
  return group.isNegative && person.startsWith("2"); // "non ti preoccupare"
}

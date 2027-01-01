// The verb of a line with what goes around it in Spanish: its pronouns, which stand before the
// auxiliary or joined to a verb ("se me ha ido", "voy a quedarme"), and who they refer to.
import type { FormTable } from "../form-table";
import type { Token } from "../token";
import { isClitic } from "./clitics";
import { isInfinitive, readJoined } from "./lemma";
import { personsOf } from "./person";

export interface LineEs {
  tokens: readonly Token[];
  lemmas: readonly string[];
  table: FormTable;
}

/** A pronoun of a verb and the token it is written in. */
export interface CliticAt {
  clitic: string;
  token: number;
}

const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/));
/** Small words Spanish lets in between the parts of a verb or of an expression. */
export const ADVERBS = words(
  `no ya nunca siempre todavía aún también tampoco solo casi bien muy más menos realmente
   verdaderamente completamente totalmente ahora hoy entonces luego antes jamás siquiera por fin`,
);
/** Verbs that share their pronouns with the one after them: "me QUIERO ir". */
const HELPERS = words(
  `haber estar poder querer deber ir tener empezar comenzar volver acabar dejar soler seguir llevar
   venir lograr conseguir necesitar intentar tratar pensar preferir saber andar ponerse poner`,
);
const LINKS = words("a que de");
const MAX_STEPS = 6;
const MAX_CLITICS = 3;
const INFINITIVE_FORM = /(?:[aeiáéí]r)(?:(?:me|te|se|nos|os)?(?:l[oae]s?)?|me|te|se|nos|os)$/;
const GERUND_FORM = /(?:[áa]|[iy][ée])ndo(?:(?:me|te|se|nos|os)?(?:l[oae]s?)?)$/;

const normalAt = (line: LineEs, i: number) => line.tokens[i]?.normal ?? "";

/** Every verb the word at `i` may be: "fue" is "ser" and "ir". */
export function verbsAt(line: LineEs, i: number): string[] {
  const readings = [line.lemmas[i], line.table.second.get(normalAt(line, i))];
  return readings.filter((l): l is string => l !== undefined && isInfinitive(l));
}
export const isInfinitiveAt = (line: LineEs, i: number) =>
  verbsAt(line, i).length > 0 && INFINITIVE_FORM.test(normalAt(line, i));
export const isGerundAt = (line: LineEs, i: number) =>
  verbsAt(line, i).length > 0 && GERUND_FORM.test(normalAt(line, i));

const isHelperAt = (line: LineEs, i: number) =>
  i >= 0 && verbsAt(line, i).some((verb) => HELPERS.has(verb));
const startsClause = (line: LineEs, i: number) =>
  i <= 0 || line.tokens[i]?.afterPunctuation === true;

/** Pronouns joined to the end of the verb at `i`. */
function joinedAt(line: LineEs, i: number): { clitics: CliticAt[]; host: string } | undefined {
  const normal = normalAt(line, i);
  const read = readJoined(normal, line.table);
  if (read === undefined || normal === read.verb || !verbsAt(line, i).includes(read.verb))
    return undefined;
  return { host: read.host, clitics: read.clitics.map((clitic) => ({ clitic, token: i })) };
}

/** The run of pronouns that ends at token `last`. */
function clusterAt(line: LineEs, last: number): CliticAt[] {
  const out: CliticAt[] = [];
  for (let i = last; i >= 0 && last - i < MAX_CLITICS && isClitic(normalAt(line, i)); i--) {
    out.unshift({ clitic: normalAt(line, i), token: i });
    if (startsClause(line, i)) break;
  }
  return out;
}

export interface VerbGroup {
  clitics: readonly CliticAt[];
  /** The verb that says who: the auxiliary, if there is one. Undefined for a bare infinitive. */
  finite: string | undefined;
  /** An order with its pronoun joined: "levántate". */
  isJoinedOrder: boolean;
  /** The token of "no" or "nunca" before it, if there is one. */
  negation: number | undefined;
}

const isNegation = (line: LineEs, i: number) => /^(?:no|nunca)$/.test(normalAt(line, i));
const isFiniteForm = (word: string) => !/(?:[aeií]r|ndo|[ai]do)$/.test(word);

/** "voy A casarme", and not "voy A casa". */
const isLink = (line: LineEs, i: number) =>
  LINKS.has(normalAt(line, i)) && isHelperAt(line, i - 1) && isInfinitiveAt(line, i + 1);

/** What belongs to the verb at token `head`: looks to its left over adverbs and helper verbs. */
export function verbGroupAt(line: LineEs, head: number): VerbGroup {
  const joined = joinedAt(line, head);
  const clitics = [...(joined?.clitics ?? [])];
  const own = joined?.host ?? normalAt(line, head);
  let finite = isFiniteForm(own) ? own : undefined;
  let negation: number | undefined;
  let at = head;
  for (let step = 0; step < MAX_STEPS && !startsClause(line, at); step++) {
    const left = at - 1;
    const normal = normalAt(line, left);
    if (isClitic(normal)) {
      const cluster = clusterAt(line, left);
      clitics.unshift(...cluster);
      const first = cluster[0]?.token ?? left;
      if (!startsClause(line, first) && isNegation(line, first - 1)) negation ??= first - 1;
      break;
    }
    if (isNegation(line, left)) negation ??= left;
    else if (isHelperAt(line, left)) {
      const helper = joinedAt(line, left);
      clitics.unshift(...(helper?.clitics ?? []));
      if (isFiniteForm(helper?.host ?? normal)) finite = helper?.host ?? normal;
    } else if (!isLink(line, left) && !ADVERBS.has(normal)) break;
    at = left;
  }
  const isJoinedOrder = joined !== undefined && isFiniteForm(joined.host);
  return { clitics, finite, isJoinedOrder, negation };
}

/** Verbs said of oneself nearly always: "para irme" needs no more proof than "para llamarme". */
const MOSTLY_REFLEXIVE = words(
  `ir quedar sentar acostar levantar duchar casar morir caer dormir callar arrepentir atrever
   suicidar enamorar equivocar quejar marchar largar despedir rendir enterar mudar emborrachar
   preocupar divertir acordar olvidar reír sentir poner encontrar portar acostumbrar apuntar
   fiar fijar negar bañar`,
);
const PERSON: Readonly<Record<string, string>> = { me: "1s", te: "2s", nos: "1p", os: "2p" };

function isOwnOrder(person: string, order: string): boolean {
  if (person === "2s") return !/(?:mos|[aeií]d)$/.test(order);
  return person === "2p" ? /[aeií]d$/.test(order) : person === "1p" && /mos$/.test(order);
}

/** Whether `clitic` is the verb's own subject: "me levanto", not "me llama" or "te llamo". */
export function isReflexive(clitic: string, group: VerbGroup, verb: string): boolean {
  const persons = group.finite === undefined ? undefined : personsOf(group.finite);
  // "se lo dejé" is "I left it to them": there, "se" is another person.
  if (clitic === "se")
    return (
      ![...(persons ?? [])].some((p) => p !== "3p" && p !== "1s") &&
      !(persons?.has("1s") === true && !/(?:ía|ba)$/.test(group.finite ?? ""))
    );
  const person = PERSON[clitic];
  if (person === undefined) return false;
  if (group.isJoinedOrder && group.finite !== undefined) return isOwnOrder(person, group.finite);
  if (persons?.has(person)) return true;
  // "cuando me muera", "antes de irme": the form does not say who.
  const isOpen = persons === undefined || (person === "1s" && /[ae]$/.test(group.finite ?? ""));
  return isOpen && MOSTLY_REFLEXIVE.has(verb) && !isIndicative(group.finite, verb);
}

/** "me pone", "me sienta": somebody else does it. */
const isIndicative = (form: string | undefined, verb: string) =>
  form !== undefined && (verb.endsWith("ar") ? /a$/.test(form) : /e$/.test(form));

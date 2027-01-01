// The Spanish subjunctive, which English hardly has: told by the ending of a form against its verb.

const PARTICIPLE = /(?:[ai]d|ch|[srp]t|est|ert)[ao]s?$/;
/** Not "compré": only "dé" and "esté" have that accent. */
const PRESENT_AR = /(?:e[sn]?|emos|éis)$|^(?:d|est)é[sn]?$/;
const PRESENT_ER_IR = /(?:a[sn]?|amos|áis)$/;
/** Endings that look the same and are not: "era", "va", "tenía", "estuve". */
const INDICATIVE = /^(?:er[ae]s?|eran|éramos|erais|va[sn]?|vamos|vais)$|ía(?:[sn]|mos|is)?$|uve$/;
/** Orders with their pronoun, "siéntese", and not "sentase": the tense has no accent there. */
const ORDER = /[áéíóú]\p{L}*[ae]se$|^dese$/u;
const IMPERFECT = /(?:(?:a|i?e)(?:ra|se)[sn]?|(?:á|i?é)(?:ra|se)mos|(?:a|i?e)(?:ra|se)is)$/;

function isImperfect(form: string, verb: string): boolean {
  if (!IMPERFECT.test(form)) return false;
  // "espera", "quiera", "pase": the last consonant is the verb's own.
  const isOwn = form.replace(/[sn]$/, "").length <= verb.length;
  return !(isOwn && /[rs]$/.test(verb.slice(0, -2))) || /^fue/.test(form);
}

/** Name of the tense in Spanish grammars, or undefined if the form is no subjunctive. */
export function subjunctiveOf(form: string, verb: string): string | undefined {
  if ([INDICATIVE, PARTICIPLE, ORDER].some((not) => not.test(form))) return undefined;
  if (isImperfect(form, verb)) return "imperfecto de subjuntivo";
  const present = verb.endsWith("ar") ? PRESENT_AR : PRESENT_ER_IR;
  return present.test(form) ? "presente de subjuntivo" : undefined;
}

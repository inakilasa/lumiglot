// The small pronouns Spanish joins to a verb: "dímelo" is "di" + "me" + "lo".
import { withoutAccents } from "./normalize";

/** A verb form without its pronouns, and the pronouns in order. */
export interface Joined {
  /** Ways the verb may be written on its own ("sentá", "sienta"). */
  hosts: readonly string[];
  clitics: readonly string[];
  /** The verb, where its form alone does not say it. */
  verb?: string;
}

const CLITICS = new Set("me te se nos os lo la los las le les".split(" "));
export const isClitic = (word: string) => CLITICS.has(word);

const DOUBLE = /^(.+?)(me|te|se|nos|os)(lo|la|los|las|le|les|me|te|nos)$/;
const SINGLE = /^(.+?)(me|te|se|nos|os|lo|la|los|las|le|les)$/;
const INFINITIVE = /[aeiáéí]r$/;
const GERUND = /(?:[áa]|[iy][ée])ndo$/;
/** What an order can end in: "habla", "come", "hablen", "hablad", "hablemos", and the short ones. */
const ORDER =
  /(?:[aeiáéí]n?|[aeií]d|mos|^(?:haz|pon|ten|ven|sal|deten|supon|propon|mantén|manten))$/;
/** "los dados", "perdidos": participles, not "dad" + "os". */
const PARTICIPLE = /[ai]dos$/;
const ACUTE: Readonly<Record<string, string>> = { a: "á", e: "é", i: "í" };

function hostsOf(stem: string, next: string): string[] {
  const plain = withoutAccents(stem);
  if (INFINITIVE.test(stem) || GERUND.test(stem)) return [plain, stem];
  // "vámonos", "sentaos": the verb loses its last letter before the pronoun.
  if (next === "nos" && plain.endsWith("mo")) return [`${plain}s`];
  const cut = next === "os" && /[aeií]$/.test(stem) ? [`${plain}d`] : [];
  if (!ORDER.test(stem)) return cut;
  // "sentate", "decime": Argentina's order carries its accent when alone.
  const last = ACUTE[plain.at(-1) ?? ""];
  return [...cut, plain, stem, ...(last ? [`${plain.slice(0, -1)}${last}`] : [])];
}

/** Every way to read `word` as a verb with pronouns, longest pronouns first. */
export function splitJoined(word: string): Joined[] {
  if (/^v[eé]te/.test(word)) return [{ hosts: ["ve"], clitics: ["te"], verb: "ir" }];
  if (PARTICIPLE.test(word)) return [];
  const out: Joined[] = [];
  for (const pattern of [DOUBLE, SINGLE]) {
    const [, stem = "", ...clitics] = pattern.exec(word) ?? [];
    const next = clitics[0];
    if (stem.length < 2 || next === undefined) continue;
    const hosts = hostsOf(stem, next);
    if (hosts.length > 0) out.push({ hosts, clitics });
  }
  return out;
}

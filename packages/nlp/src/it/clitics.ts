// The small pronouns Italian joins to a verb: "dimmelo" is "dì" + "mi" + "lo".

/** A verb form without its pronouns, and the pronouns in order, in their plain form. */
export interface Joined {
  /** Ways the verb may be written on its own ("far" → "fare", "far"). */
  hosts: readonly string[];
  clitics: readonly string[];
  /** The verb, where its form alone does not say it. */
  verb?: string;
}

/** "me lo", "se ne": the first pronoun changes its vowel before the second. */
const PLAIN: Readonly<Record<string, string>> = {
  me: "mi",
  te: "ti",
  se: "si",
  ce: "ci",
  ve: "vi",
  "m'": "mi",
  "t'": "ti",
  "s'": "si",
  "c'": "ci",
  "v'": "vi",
  "n'": "ne",
  "l'": "l'",
  glie: "gli",
};
export const plainClitic = (word: string) => PLAIN[word] ?? word;

const PROCLITIC = new Set(
  "mi ti si ci vi lo la li le ne gli me te se ce ve m' t' s' c' v' n' l'".split(" "),
);
export const isProclitic = (word: string) =>
  PROCLITIC.has(word) || /^glie(?:l[oaie]|ne|l')$/.test(word);

/** Pronouns written as one word before a verb: "gliene" is two. */
export function splitProclitic(word: string): readonly string[] {
  const joined = /^glie(l[oaie]|ne|l')$/.exec(word)?.[1];
  return joined === undefined ? [plainClitic(word)] : ["gli", joined];
}

const DOUBLE = /^(.+?)(me|te|se|ce|ve|glie)(lo|la|li|le|ne)$/;
const SINGLE = /^(.+?)(mi|ti|si|ci|vi|lo|la|li|le|ne|gli)$/;
/** One-syllable orders double the consonant: "dammi", "vacci", "fallo", "stammi", "dille". */
const SHORT_ORDER: ReadonlyMap<string, string> = new Map([
  ["da", "dare"],
  ["di", "dire"],
  ["fa", "fare"],
  ["sta", "stare"],
  ["va", "andare"],
]);
const INFINITIVE = /(?:ar|er|ir|or|ur)$/;
const GERUND = /(?:ando|endo)$/;
/** What an order can end in: "parla", "senti", "andiamo", "andate". */
const ORDER = /[aei]$|iamo$/;

function hostsOf(stem: string): string[] {
  if (INFINITIVE.test(stem)) {
    // "porlo" is "porre", "farlo" is "fare".
    return stem.endsWith("or") || stem.endsWith("ur") ? [`${stem}re`] : [`${stem}e`];
  }
  if (GERUND.test(stem) || ORDER.test(stem)) return [stem];
  return [];
}

/** Every way to read `word` as a verb with pronouns, longest pronouns first. */
export function splitJoined(word: string): Joined[] {
  const out: Joined[] = [];
  for (const pattern of [DOUBLE, SINGLE]) {
    const [, stem = "", ...clitics] = pattern.exec(word) ?? [];
    const first = clitics[0];
    if (stem.length < 2 || first === undefined) continue;
    const plain = clitics.map(plainClitic);
    const short = stem.endsWith(first.charAt(0)) ? stem.slice(0, -1) : "";
    const verb = SHORT_ORDER.get(short);
    const hosts = verb === undefined ? hostsOf(stem) : [short];
    if (hosts.length > 0) out.push({ hosts, clitics: plain, ...(verb && { verb }) });
  }
  return out;
}

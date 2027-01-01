// Reads Spanish from the English Wiktionary, as Sean Reed's exports give it: a dictionary (SQLite) and
// a table of forms (see data/es/SOURCE.md and data/es-en/SOURCE.md).
import { DatabaseSync } from "node:sqlite";

const MAX_GLOSSES = 4;
const MAX_SENSES = 4;
const MAX_GLOSS = 48;
const POS = {
  noun: "n",
  verb: "v",
  adj: "adj",
  adv: "adv",
  intj: "intj",
  prep: "prep",
  conj: "conj",
  pron: "pron",
  det: "det",
  article: "det",
  contraction: "prep",
  num: "num",
  phrase: "phrase",
  prep_phrase: "phrase",
  adv_phrase: "phrase",
  proverb: "phrase",
  particle: "adv",
};
const ORDER = ["det", "pron", "prep", "conj", "v", "n", "adj", "adv", "intj", "num", "phrase"];
/** Labels that make a meaning one a film seldom needs. */
const RARE =
  /\b(?:obsolete|archaic|rare|dated|historical|heraldry|botany|zoology|ornithology|nautical|mathematics|geometry|law|chemistry|linguistics|grammar|phonetics|biology|anatomy|printing|typography|architecture|carpentry|bullfighting|music|literary|poetic|philosophy|physics|geology|computing|Lunfardo|cant|Philippines|Louisiana|New Mexico)\b/i;
const PLACES =
  /\b(?:Spain|Latin America|Mexico|Argentina|Chile|Colombia|Peru|Cuba|Venezuela|Uruguay|Rioplatense|Caribbean|Central America|South America|Puerto Rico|Ecuador|Bolivia|Paraguay|Dominican Republic|Costa Rica|Guatemala|Honduras|El Salvador|Nicaragua|Panama|Canary Islands|Andalusia|Andes)\b/g;
const PROSE =
  /(?:spelling|plural|form|misconstruction|misspelling|equivalent) of\b|^(?:(?:only )?used |indicat|express|introduc|denot|translated|name of|senses |alternative |said of|synonym|abbreviation|a (?:kind|type|species|traditional|diminutive|typical)|an? .{28,}|the .{30,}|any (?:of|species)|someone who|one who|person who|of or |relating )/i;

/** "(Spain, colloquial) dude, guy" → its labels and the rest. */
function splitLabels(definition) {
  const labels = [];
  let rest = definition.trim();
  const label = /^\(((?:[^()]|\([^()]*\))*)\)[:,]?\s*/;
  for (let m = label.exec(rest); m; m = label.exec(rest)) {
    labels.push(m[1]);
    rest = rest.slice(m[0].length);
  }
  return { labels: labels.join(", "), rest };
}

const strip = (text) =>
  text
    .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, "")
    .replace(/\s*\(.*$/, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/^(?:also|especially|literally|i\.e\.|e\.g\.)[:,]?\s*/i, "")
    .replace(/[.:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

/** The short meanings of one definition; prose is left out. */
function glossesOf(definition, isVerb) {
  const { labels, rest } = splitLabels(definition);
  const places = [...new Set(labels.match(PLACES) ?? [])];
  const text = strip(rest);
  const glosses = text
    .split(/\s*[,;]\s*/)
    .map((gloss) => (isVerb ? gloss.replace(/^to /, "") : gloss))
    .filter(
      (g) =>
        /\p{L}/u.test(g) &&
        g.length <= MAX_GLOSS &&
        !PROSE.test(g) &&
        !/^(?:etc|or|and|e\.g)\b/.test(g),
    );
  const weight = (RARE.test(labels) ? 2 : 0) + (places.length > 0 ? 1 : 0);
  const where = places.length > 0 && places.length <= 2 ? ` (${places.join(", ")})` : "";
  const isLocal = places.length > 0;
  const shown = where && glosses[0] ? [`${glosses[0]}${where}`] : isLocal ? [] : glosses;
  return { glosses: shown, weight };
}

/** First gloss of every meaning, then the second ones, without repeats. */
function interleave(lists) {
  const out = new Map();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++)
    for (const list of lists) if (list[i]) out.set(list[i].toLowerCase(), list[i]);
  return [...out.values()];
}

/** "to" once: "to run, flow". */
const withTo = (glosses) =>
  glosses.map((gloss, i) => (i === 0 && !/^(?:to |must|can )/.test(gloss) ? `to ${gloss}` : gloss));

function toSense(part, senses) {
  const pos = POS[part];
  const meanings = senses
    .map(({ definition }) => glossesOf(definition, pos === "v"))
    .filter((m) => m.glosses.length > 0)
    .sort((a, b) => a.weight - b.weight);
  const usual = meanings.filter((m) => m.weight < 2);
  const glosses = interleave((usual.length > 0 ? usual : meanings).map((m) => m.glosses)).slice(
    0,
    MAX_GLOSSES,
  );
  return glosses.length === 0 ? undefined : [pos, pos === "v" ? withTo(glosses) : glosses, []];
}

/** A word that is a noun and an adjective is first the one with more meanings. */
function order(a, b, weights) {
  const isNamed = ([pos]) => pos === "n" || pos === "adj";
  if (isNamed(a) && isNamed(b)) return weights.get(b) - weights.get(a);
  return ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]);
}

/** The JSON of a row; stops the build if its shape is not the one this script was written for. */
function readEntry(json) {
  const entry = JSON.parse(json);
  const isText = (value) => typeof value === "string";
  const isSense = (sense) => isText(sense?.definition);
  const isGender =
    entry?.genders === undefined || entry.genders === null || Array.isArray(entry.genders);
  if (!Array.isArray(entry?.senses) || !entry.senses.every(isSense) || !isGender)
    throw new Error(`Unexpected dictionary entry: ${json.slice(0, 120)}`);
  return entry;
}

/** Headword → senses by part of speech, and the gender of the nouns that have only one. */
export function readDictionary(path, normalize) {
  const db = new DatabaseSync(path, { readOnly: true });
  const byTerm = new Map();
  const genders = new Map();
  const weights = new Map();
  for (const row of db.prepare("SELECT headword, part_of_speech, entry FROM entries").all()) {
    const { headword, part_of_speech: part, entry } = row;
    if (!(part in POS) || /^\p{Lu}/u.test(headword)) continue;
    const { senses, genders: gender } = readEntry(entry);
    const sense = toSense(part, senses);
    const term = normalize(headword);
    if (part === "noun") genders.set(term, [...(genders.get(term) ?? []), ...(gender ?? [])]);
    if (!sense) continue;
    weights.set(sense, senses.length);
    const known = byTerm.get(term) ?? [];
    const same = known.find(([pos]) => pos === sense[0]);
    if (same) same[1] = interleave([same[1], sense[1]]).slice(0, MAX_GLOSSES);
    else known.push(sense);
    byTerm.set(term, known);
  }
  db.close();
  for (const [term, senses] of byTerm)
    byTerm.set(term, senses.sort((a, b) => order(a, b, weights)).slice(0, MAX_SENSES));
  return { senses: byTerm, genders };
}

// How often a form of a word is heard, roughly; only the proportions matter (see morph-it.mjs).
function verbShare(form, lemma) {
  const stem = lemma.slice(0, -2);
  if (form === lemma) return 0.2;
  if (/ndo$/.test(form)) return 0.03;
  if (/(?:[aií]d|ch|[srp]t|est|ert|us)[oa]s?$/.test(form) && !form.endsWith(`${stem}o`))
    return form.endsWith("o") ? 0.14 : form.endsWith("a") ? 0.03 : 0.015;
  if (/(?:me|te|se|nos|lo|la|le|los|las|les)$/.test(form) && form.length > lemma.length)
    return 0.005;
  if (form === `${stem}a` || form === `${stem}e`) return 0.14;
  if (/(?:as|es)$/.test(form)) return 0.07;
  if (/[^ií]o$/.test(form)) return 0.08;
  if (/(?:an|en)$/.test(form)) return 0.04;
  return 0.015;
}

/** Readings of every form, `Map<form, Map<lemma, share>>`, and the lemmas that are adjectives. */
export function readForms(text, normalize) {
  const readings = new Map();
  const adjectives = new Set();
  const isVerb = (word) => /(?:[aei]r|ír)$/.test(word);
  for (const line of text.split("\n")) {
    const [raw, part, ...lemmas] = line.split("\t");
    if (!raw || !part) continue;
    const form = normalize(raw);
    for (const written of lemmas) {
      const lemma = normalize(written);
      if (/^\p{Lu}/u.test(written) || (part === "VERB" && !isVerb(lemma))) continue;
      const share = {
        VERB: () => verbShare(form, lemma),
        NOUN: () => (form === lemma ? 0.72 : 0.28),
        ADJ: () => (form === lemma ? 0.4 : 0.2),
        ADV: () => 1,
      }[part]?.();
      if (!share) continue;
      if (part === "ADJ") adjectives.add(lemma);
      const byLemma = readings.get(form) ?? new Map();
      byLemma.set(lemma, (byLemma.get(lemma) ?? 0) + share);
      readings.set(form, byLemma);
    }
  }
  return { readings, adjectives };
}

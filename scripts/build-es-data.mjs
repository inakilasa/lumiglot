// Builds data/es (frequency list, table of forms) and data/es-en/dictionary.json from pinned sources
// (see data/es/SOURCE.md and data/es-en/SOURCE.md). Usage: node scripts/build-es-data.mjs
// Needs Node >= 22.18 (type stripping, SQLite). Downloads to a temp dir, checks every SHA-256, writes
// the files and deletes the temp dir. LUMIGLOT_REPORT=<dir> also writes what to review.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readsInEnglish } from "./lib/cognates-en.mjs";
import {
  addHandWritten,
  download,
  expressionLines,
  handWritten,
  importNlp,
  splitMeanings,
} from "./lib/data-build.mjs";
import { rankReadings, readCounts, writeLemmas } from "./lib/morph-it.mjs";
import { NOT_LEMMAS } from "./lib/spanish-fixed.mjs";
import {
  chooseLemmas,
  frequencyWords,
  joinUnaccented,
  usefulReadings,
} from "./lib/spanish-words.mjs";
import { readDictionary, readForms } from "./lib/wiktionary.mjs";

const HF = "https://huggingface.co/datasets/sean-reed";
const SOURCES = {
  frequency: {
    url: "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_50k.txt",
    sha256: "dcff3ad4316192f4dc4ff7d26e637c6ff314ef1ca0f3f720c5649018a71056c0",
  },
  forms: {
    url: `${HF}/wiktionary-lemmas/resolve/2ea98df97123d6fac842fd0711f9b719625419b6/es.tsv`,
    sha256: "564aaaefb2f8beca8431434aefe5cc9886673920a0ab5725ba68ce689f59923f",
  },
  dictionary: {
    url: `${HF}/wiktionary-dictionary/resolve/499c2ae96ad3bb024cdbb9c68f9634f8dba33458/en/es.db`,
    sha256: "39bb3f9fd285c8107824f45b3e03fb614c0e362b0f05119c07512a9f49ceb91f",
  },
};

const { normalizeEs } = await importNlp("es/normalize.ts");
const { tokenizeEs } = await importNlp("es/tokenize.ts");
const { readJoined } = await importNlp("es/lemma.ts");
const { canonicalOf } = await importNlp("form-table.ts");
const { FALSE_FRIENDS_ES_EN } = await importNlp("es/priority-list.ts");
const { serializeDictionary } = await importNlp("dictionary/format.ts");

const root = new URL("..", import.meta.url);
const write = (path, text) => writeFileSync(new URL(path, root), text);
const EXPRESSIONS = "data/es-en/expressions.txt";
const WORDS = "data/es-en/words.txt";

async function readSources(dir) {
  const list = await download(SOURCES.frequency, dir, "es_50k.txt");
  const forms = await download(SOURCES.forms, dir, "es.tsv");
  const database = await download(SOURCES.dictionary, dir, "es.db");
  return {
    counts: readCounts(readFileSync(list, "utf8"), normalizeEs),
    ...readForms(readFileSync(forms, "utf8"), normalizeEs),
    ...readDictionary(database, normalizeEs),
  };
}

/** The meaning of a false friend says what it is not. */
function addFalseFriends(entries) {
  for (const [lemma, meaning] of FALSE_FRIENDS_ES_EN) {
    const old = entries.get(lemma) ?? [["word", [], []]];
    entries.set(lemma, [[old[0][0], splitMeanings(meaning), []], ...old.slice(1)]);
  }
}

/** "n" → "nm" or "nf": a learner needs the gender, and English has none to guess it from. */
function addGenders(entries, genders) {
  for (const [term, senses] of entries) {
    const known = new Set(genders.get(term) ?? []);
    const tag = known.size === 1 ? { masculine: "nm", feminine: "nf" }[[...known][0]] : undefined;
    if (!tag) continue;
    entries.set(
      term,
      senses.map(([pos, ...rest]) => [pos === "n" ? tag : pos, ...rest]),
    );
  }
}

/** Lemma → its best place in the list. */
function rankLemmas(words, lemmaOf) {
  const ranked = new Map();
  words.forEach((word, i) => {
    const lemma = lemmaOf.get(word) ?? word;
    if (!ranked.has(lemma)) ranked.set(lemma, i + 1);
  });
  return ranked;
}

function report(dir, { words, ranked, entries, tables, rankedReadings, transparent }) {
  mkdirSync(dir, { recursive: true });
  const save = (name, lines) => writeFileSync(join(dir, name), `${lines.join("\n")}\n`);
  const lemmas = [...ranked];
  const meaning = ([l, r]) =>
    `${r} ${l} = ${entries
      .get(l)
      .map(([p, g]) => `${p}:${g.join(",")}`)
      .join(" | ")}`;
  const missing = lemmas.filter(([l]) => !entries.has(l));
  save(
    "no-meaning.txt",
    missing.map(([l, r]) => `${r} ${l}`),
  );
  save(
    "transparent.txt",
    transparent.map((l) => `${l} = ${entries.get(l)[0][1][0]}`),
  );
  save("meanings.txt", lemmas.filter(([l]) => entries.has(l)).map(meaning));
  save(
    "readings.txt",
    words
      .filter((w) => tables.second.has(w) || (rankedReadings.get(w)?.length ?? 0) > 1)
      .map((w) => `${w}>${tables.first.get(w) ?? "="}/${tables.second.get(w) ?? ""}`),
  );
  save(
    "rules.txt",
    words
      .filter((w) => !rankedReadings.has(w) && tables.first.has(w))
      .map((w) => `${w}>${tables.first.get(w)}`),
  );
}

const dir = mkdtempSync(join(tmpdir(), "lumiglot-es-"));
try {
  const source = await readSources(dir);
  const expressions = new Map(
    handWritten(EXPRESSIONS).map(([pattern, meanings]) => [canonicalOf(pattern), meanings]),
  );
  const all = new Map([...source.senses].filter(([term]) => !NOT_LEMMAS.has(term)));
  // What is written by hand is the whole entry: nothing of Wiktionary's is left beside it.
  for (const [term] of handWritten(WORDS)) all.delete(term.split(":")[1]);
  addHandWritten(all, { expressions, words: WORDS });
  addFalseFriends(all);
  const isKnown = (word) => source.readings.has(word) || all.has(word);
  const { counts, aliases } = joinUnaccented(source.counts, isKnown);
  const readings = usefulReadings(source.readings, { explained: all, counts });
  const rankedReadings = rankReadings(readings, counts);
  const verbs = {
    first: new Map([...rankedReadings].map(([form, [[lemma]]]) => [form, lemma])),
    second: new Map(
      [...rankedReadings].flatMap(([form, [, other]]) => (other ? [[form, other[0]]] : [])),
    ),
    lemmas: new Set([...rankedReadings.values()].flatMap((options) => options.map(([l]) => l))),
  };
  const joined = (word) => readJoined(word, verbs)?.verb;
  const words = frequencyWords(
    counts,
    tokenizeEs,
    (word) => readings.has(word) || all.has(word) || joined(word) !== undefined,
  );
  const tables = chooseLemmas({
    ranked: rankedReadings,
    listed: new Set(words),
    explained: new Set(all.keys()),
    adjectives: source.adjectives,
    counts,
    readJoined: joined,
    aliases,
  });
  const ranked = rankLemmas(words, tables.first);
  const wanted = new Set([
    ...ranked.keys(),
    ...tables.first.values(),
    ...tables.second.values(),
    ...expressions.keys(),
  ]);
  const entries = new Map([...all].filter(([term]) => wanted.has(term)));
  const transparent = [...ranked.keys()].filter(
    (lemma) =>
      entries.has(lemma) &&
      !FALSE_FRIENDS_ES_EN.has(lemma) &&
      readsInEnglish(lemma, entries.get(lemma)[0][1]),
  );
  addGenders(entries, source.genders);
  write("data/es/frequency-25k.txt", `${words.join("\n")}\n`);
  write("data/es/lemmas.txt", `${writeLemmas(tables, transparent)}${expressionLines(EXPRESSIONS)}`);
  write("data/es-en/dictionary.json", serializeDictionary(entries));
  console.log(
    `${words.length} words, ${tables.first.size} forms, ${entries.size} headwords, ${transparent.length} transparent`,
  );
  for (const top of [2_000, 5_000, 10_000, 25_000]) {
    const inTop = [...ranked].filter(([, rank]) => rank <= top).map(([lemma]) => lemma);
    const covered = inTop.filter((lemma) => entries.has(lemma)).length;
    console.log(`lemmas in top ${top}: ${covered}/${inTop.length}`);
  }
  if (process.env.LUMIGLOT_REPORT)
    report(process.env.LUMIGLOT_REPORT, {
      words,
      ranked,
      entries,
      tables,
      rankedReadings,
      transparent,
    });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

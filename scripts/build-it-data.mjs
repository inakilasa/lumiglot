// Builds data/it (frequency list, lemma table) and data/it-es/dictionary.json from pinned sources
// (see data/it/SOURCE.md and data/it-es/SOURCE.md). Usage: node scripts/build-it-data.mjs
// Needs Node >= 22.18 (type stripping), `dpkg-deb` and `tar`. Downloads to a temp dir, checks every
// SHA-256, writes the files and deletes the temp dir. LUMIGLOT_REPORT=<dir> also writes what to review.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { looksAlike } from "./lib/cognates.mjs";
import {
  addHandWritten,
  download,
  expressionLines,
  handWritten,
  importNlp,
  splitMeanings,
} from "./lib/data-build.mjs";
import { readEntries, toSenses } from "./lib/dictd.mjs";
import {
  chooseLemmas,
  frequencyWords,
  rankReadings,
  readCounts,
  readMorphIt,
  readParticiples,
  writeLemmas,
} from "./lib/morph-it.mjs";

const SOURCES = {
  frequency: {
    url: "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/it/it_50k.txt",
    sha256: "bb96cdcb56d28342c1e909db6b2525448b7767136b7e86a2ccc649a1be66fc19",
  },
  words: {
    url: "https://registry.npmjs.org/morph-it-helper/-/morph-it-helper-5.4.0.tgz",
    sha256: "13289ef6e7a5b52670b5783fc9e592dc1420e44f412b23b72689d90e7b665010",
  },
  verbs: {
    url: "https://registry.npmjs.org/italian-verbs-dict/-/italian-verbs-dict-3.4.0.tgz",
    sha256: "eeb5e913fb201c4b759ac16979761ba3920808443812220c02728c7e2751ede2",
  },
  dictionary: {
    url: "http://archive.ubuntu.com/ubuntu/pool/universe/f/freedict-wikdict/dict-freedict-ita-spa_2024.11.01-2build1_all.deb",
    sha256: "5482010b6570bfb6232cf2a3c1a55d0b9a2bf1cbfb06b758fcbec516f4c23be6",
  },
};
const DICTD = "usr/share/dictd/freedict-ita-spa";

const { normalizeIt } = await importNlp("it/normalize.ts");
const { tokenizeIt } = await importNlp("it/tokenize.ts");
const { readJoined } = await importNlp("it/lemma.ts");
const { canonicalOf } = await importNlp("it/mwe-list.ts");
const { FALSE_FRIENDS_IT_ES } = await importNlp("it/priority-list.ts");
const { serializeDictionary } = await importNlp("dictionary/format.ts");

const root = new URL("..", import.meta.url);
const write = (path, text) => writeFileSync(new URL(path, root), text);
const EXPRESSIONS = "data/it-es/expressions.txt";
const WORDS = "data/it-es/words.txt";

function unpackJson(archive, dir, file) {
  mkdirSync(dir);
  execFileSync("tar", ["-xzf", archive, "-C", dir, `package/${file}`]);
  return JSON.parse(readFileSync(join(dir, "package", file), "utf8"));
}

async function readSources(dir) {
  const list = await download(SOURCES.frequency, dir, "it_50k.txt");
  const words = await download(SOURCES.words, dir, "words.tgz");
  const verbs = await download(SOURCES.verbs, dir, "verbs.tgz");
  const deb = await download(SOURCES.dictionary, dir, "dictionary.deb");
  execFileSync("dpkg-deb", ["-x", deb, join(dir, "deb")]);
  const conjugations = unpackJson(verbs, join(dir, "verbs"), "dist/verbs.json");
  return {
    participles: readParticiples(conjugations, normalizeIt),
    counts: readCounts(readFileSync(list, "utf8"), normalizeIt),
    readings: readMorphIt(
      {
        verbs: conjugations,
        nouns: unpackJson(words, join(dir, "nouns"), "resources_pub/nouns.json"),
        adjectives: unpackJson(words, join(dir, "adjectives"), "resources_pub/adjectives.json"),
      },
      normalizeIt,
    ),
    senses: toSenses(
      readEntries(
        gunzipSync(readFileSync(join(dir, "deb", `${DICTD}.dict.dz`))),
        readFileSync(join(dir, "deb", `${DICTD}.index`), "utf8"),
      ),
      normalizeIt,
    ),
  };
}

/** The meaning of a false friend says what it is not. */
function addFalseFriends(entries) {
  for (const [lemma, meaning] of FALSE_FRIENDS_IT_ES) {
    const old = entries.get(lemma) ?? [["word", [], []]];
    const [pos, , definitions] = old[0];
    entries.set(lemma, [[pos, splitMeanings(meaning), definitions], ...old.slice(1)]);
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

function transparentLemmas(ranked, entries) {
  return [...ranked.keys()].filter((lemma) => {
    const senses = entries.get(lemma);
    if (!senses || lemma.length < 4 || FALSE_FRIENDS_IT_ES.has(lemma)) return false;
    return looksAlike(lemma, senses[0][1][0]);
  });
}

function report(dir, { words, ranked, entries, tables, rankedReadings, transparent }) {
  mkdirSync(dir, { recursive: true });
  const save = (name, lines) => writeFileSync(join(dir, name), `${lines.join("\n")}\n`);
  const lemmas = [...ranked];
  save(
    "no-meaning.txt",
    lemmas.filter(([l]) => !entries.has(l)).map(([l, r]) => `${r} ${l}`),
  );
  save(
    "transparent.txt",
    transparent.map((l) => `${ranked.get(l)} ${l} = ${entries.get(l)[0][1][0]}`),
  );
  save(
    "meanings.txt",
    lemmas
      .filter(([l]) => entries.has(l))
      .map(
        ([l, r]) =>
          `${r} ${l} = ${entries
            .get(l)
            .map(([p, g]) => `${p}:${g.join(",")}`)
            .join(" | ")}`,
      ),
  );
  save(
    "ambiguous.txt",
    words.flatMap((word) => {
      const options = rankedReadings.get(word) ?? [];
      const shown = options.map(([l, share]) => `${l}:${share.toFixed(2)}`).join(" ");
      return options.length > 1 ? [`${word} → ${tables.first.get(word) ?? word} [${shown}]`] : [];
    }),
  );
  save(
    "rules.txt",
    words
      .filter((w) => !rankedReadings.has(w) && tables.first.has(w))
      .map((w) => `${w} → ${tables.first.get(w)}`),
  );
}

const dir = mkdtempSync(join(tmpdir(), "lumiglot-it-"));
try {
  const { counts, readings, senses, participles } = await readSources(dir);
  const expressions = new Map(
    handWritten(EXPRESSIONS).map(([pattern, meanings]) => [canonicalOf(pattern), meanings]),
  );
  const all = new Map(senses);
  addHandWritten(all, { expressions, words: WORDS });
  addFalseFriends(all);
  const rankedReadings = rankReadings(readings, counts);
  const verbs = {
    first: new Map([...rankedReadings].map(([form, [[lemma]]]) => [form, lemma])),
    second: new Map(
      [...rankedReadings].flatMap(([form, [, other]]) => (other ? [[form, other[0]]] : [])),
    ),
    lemmas: new Set([...rankedReadings.values()].flatMap((options) => options.map(([l]) => l))),
  };
  const joined = (word) => readJoined(word, verbs)?.verb;
  const written = new Set(handWritten(WORDS).map(([term]) => term.split(":")[1]));
  const isItalian = (word) =>
    readings.has(word) ||
    all.has(word) ||
    written.has(word) ||
    word.endsWith("'") ||
    (/[lrn]$/.test(word) && (readings.has(`${word}e`) || readings.has(`${word}o`))) ||
    joined(word) !== undefined;
  const words = frequencyWords(counts, tokenizeIt, isItalian);
  const tables = chooseLemmas({
    ranked: rankedReadings,
    listed: new Set(words),
    explained: new Set(all.keys()),
    isNoun: (word) => all.get(word)?.some(([pos]) => pos === "n") === true,
    readJoined: joined,
    participles,
  });
  const ranked = rankLemmas(words, tables.first);
  const wanted = new Set([
    ...ranked.keys(),
    ...tables.first.values(),
    ...tables.second.values(),
    ...expressions.keys(),
    ...written,
  ]);
  const entries = new Map([...all].filter(([term]) => wanted.has(term)));
  const transparent = transparentLemmas(ranked, entries);
  write("data/it/frequency-25k.txt", `${words.join("\n")}\n`);
  write("data/it/lemmas.txt", `${writeLemmas(tables, transparent)}${expressionLines(EXPRESSIONS)}`);
  write("data/it-es/dictionary.json", serializeDictionary(entries));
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

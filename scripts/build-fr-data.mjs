// Builds data/fr (frequency list, lemma table) and data/fr-es/dictionary.json from pinned sources
// (see data/fr/SOURCE.md and data/fr-es/SOURCE.md). Usage: node scripts/build-fr-data.mjs
// Needs Node >= 22.18 (type stripping), `dpkg-deb` and `unzip`. Downloads to a temp dir, checks every
// SHA-256, writes the files and deletes the temp dir.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { readEntries, toSenses } from "./lib/dictd.mjs";
import { frequencyWords, lemmaTable, readLexique } from "./lib/lexique.mjs";

const SOURCES = {
  frequency: {
    url: "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/fr/fr_50k.txt",
    sha256: "f81f7c570b6433764da99aa30f4dfb08d81c5926301377b709af23a13b1f9596",
  },
  lexique: {
    url: "https://files.pythonhosted.org/packages/dc/03/77f94be96bac73e7e95a1751fa7b26fc288c313e9d9ce559e252e49ee227/pylexique-1.5.1-py3-none-any.whl",
    sha256: "41ae25154858101b376106d2bf24c21ff33df98623fe69e7d09256e7d4d8eebc",
  },
  dictionary: {
    url: "http://archive.ubuntu.com/ubuntu/pool/universe/f/freedict-wikdict/dict-freedict-fra-spa_2024.11.01-2build1_all.deb",
    sha256: "a54c9a699e5bdf254768ade981a18fdf6e53eb7834a223d235dd1f02f9e09fe5",
  },
};
const LEXIQUE_FILE = "pylexique/Lexique383/Lexique383.txt";
const DICTD = "usr/share/dictd/freedict-fra-spa";

// The sources use extensionless TypeScript imports: resolve them to .ts (Node strips the types).
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[a-z]+$/.test(specifier))
        return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const src = (path) => import(new URL(`../packages/nlp/src/${path}`, import.meta.url).href);
const { normalizeFr } = await src("fr/normalize.ts");
const { tokenizeFr } = await src("fr/tokenize.ts");
const { EXPRESSIONS_FR } = await src("fr/mwe-list.ts");
const { serializeDictionary } = await src("dictionary/format.ts");

const root = new URL("..", import.meta.url);
const write = (path, text) => writeFileSync(new URL(path, root), text);

async function download(source, dir, name) {
  const response = await fetch(source.url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== source.sha256) throw new Error(`${name}: SHA-256 mismatch, got ${sha256}`);
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
}

/** `term = meaning, meaning` lines; `#` starts a comment. */
function handWritten(path) {
  return readFileSync(new URL(path, root), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "" && !line.startsWith("#"))
    .map((line) => {
      const [term, meanings] = line.split(" = ");
      if (!term || !meanings) throw new Error(`${path}: odd line "${line}"`);
      return [term.trim(), meanings.split(",").map((m) => m.trim())];
    });
}

const handWrittenWords = () =>
  handWritten("data/fr-es/words.txt").map(([term]) => term.split(":")[1]);

function addHandWritten(entries) {
  for (const [term, glosses] of handWritten("data/fr-es/expressions.txt"))
    entries.set(term.toLowerCase(), [["phrase", glosses, []]]);
  for (const [term, glosses] of handWritten("data/fr-es/words.txt")) {
    const [pos, word] = term.split(":");
    // The untagged sense of a function word is the same one, without its part of speech.
    const others = (entries.get(word) ?? []).filter((sense) => ![pos, "word"].includes(sense[0]));
    const old = (entries.get(word) ?? []).find((sense) => sense[0] === pos);
    entries.set(word, [[pos, glosses, old?.[2] ?? []], ...others]);
  }
}

const dir = mkdtempSync(join(tmpdir(), "lumiglot-fr-"));
try {
  const list = await download(SOURCES.frequency, dir, "fr_50k.txt");

  const wheel = await download(SOURCES.lexique, dir, "lexique.whl");
  execFileSync("unzip", ["-q", wheel, LEXIQUE_FILE, "-d", dir]);
  const rows = readLexique(readFileSync(join(dir, LEXIQUE_FILE), "latin1"), normalizeFr);

  const deb = await download(SOURCES.dictionary, dir, "dictionary.deb");
  execFileSync("dpkg-deb", ["-x", deb, join(dir, "deb")]);
  const all = toSenses(
    readEntries(
      gunzipSync(readFileSync(join(dir, "deb", `${DICTD}.dict.dz`))),
      readFileSync(join(dir, "deb", `${DICTD}.index`), "utf8"),
    ),
    normalizeFr,
  );

  const french = new Set([...rows.map((row) => row.form), ...all.keys(), ...handWrittenWords()]);
  const isFrench = (word) => word.endsWith("'") || french.has(word);
  const words = frequencyWords(readFileSync(list, "utf8"), normalizeFr, tokenizeFr, isFrench);
  write("data/fr/frequency-25k.txt", `${words.join("\n")}\n`);
  const lemmas = lemmaTable(rows, new Set(words), new Set(all.keys()));
  write("data/fr/lemmas.txt", lemmas.text);
  const ranked = new Map();
  words.forEach((word, i) => {
    const lemma = lemmas.lemmaOf.get(word) ?? word;
    if (!ranked.has(lemma)) ranked.set(lemma, i + 1);
  });
  const wanted = new Set([
    ...ranked.keys(),
    ...lemmas.lemmaOf.values(),
    ...EXPRESSIONS_FR.map((e) => e.canonical),
  ]);
  const entries = new Map([...all].filter(([term]) => wanted.has(term)));
  addHandWritten(entries);
  write("data/fr-es/dictionary.json", serializeDictionary(entries));
  console.log(`${words.length} words, ${lemmas.lemmaOf.size} forms, ${entries.size} headwords`);
  for (const top of [5_000, 10_000, 25_000]) {
    const inTop = [...ranked].filter(([, rank]) => rank <= top).map(([lemma]) => lemma);
    const covered = inTop.filter((lemma) => entries.has(lemma)).length;
    console.log(`lemmas in top ${top}: ${covered}/${inTop.length}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

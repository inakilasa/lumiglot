// Builds data/en-es/dictionary.json from the pinned FreeDict eng-spa release (ADR-0005, data/en-es/SOURCE.md).
// Usage: node scripts/build-en-es-dictionary.mjs [--expressions]
// --expressions: no download, only puts data/en-es/expressions.txt into the file there is.
// Needs Node >= 22.18 (type stripping, registerHooks).
// Downloads the archive to a temp dir, checks its SHA-512, extracts the TEI, streams it through the
// filter (our lemmas + expressions), writes the compact file and deletes the temp dir. Needs `tar` with xz.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const RELEASE = "2026.12.07";
const URL_ARCHIVE = `https://download.freedict.org/dictionaries/eng-spa/${RELEASE}/freedict-eng-spa-${RELEASE}.src.tar.xz`;
const SHA512 =
  "f8667d03b6d2ab414dbd2e31927c3c99d44972b2183859eb8b469c5004c5122ae238263b475718f11baa614359182d3419e3067c5823a99093f1f0208a7e3897";
const TEI_SHA256 = "1623c7285b00b3deb96c8154808558ba57b5f9203fed7058a6efb2153e73c580";
const MAX_ARCHIVE_BYTES = 20_000_000;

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
const { lemmatizeEn } = await src("en/lemma.ts");
const { buildMweIndex } = await src("en/mwe.ts");
const { parseFrequencyList } = await src("frequency.ts");
const { createTeiReader, DictionaryBuilder } = await src("dictionary/tei.ts");
const { parseExpressions } = await src("dictionary/expressions-file.ts");
const { parseDictionary, serializeDictionary } = await src("dictionary/format.ts");

const root = new URL("..", import.meta.url);
const frequency = parseFrequencyList(
  readFileSync(new URL("data/en/frequency-25k.txt", root), "utf8"),
);
const isKnown = (word) => frequency.has(word);
const lemmaRank = new Map();
for (const [word, rank] of [...frequency].sort((a, b) => a[1] - b[1])) {
  const lemma = lemmatizeEn(word, isKnown);
  if (!lemmaRank.has(lemma)) lemmaRank.set(lemma, rank);
}
const expressions = new Set(
  [...buildMweIndex((w) => lemmatizeEn(w, isKnown)).values()]
    .flat()
    .map((p) => p.canonical.toLowerCase()),
);
const wanted = new Set([...lemmaRank.keys(), ...expressions]);

/** Our own meanings of the expressions win over FreeDict's. */
function withExpressions(entries) {
  // Expressions no longer in the lists go: a full build would not take them either.
  const kept = [...entries].filter(([term]) => !term.includes(" ") || expressions.has(term));
  const merged = new Map(kept);
  const text = readFileSync(new URL("data/en-es/expressions.txt", root), "utf8");
  for (const [expression, sense] of parseExpressions(text)) merged.set(expression, [sense]);
  return merged;
}
const target = new URL("data/en-es/dictionary.json", root);
if (process.argv.includes("--expressions")) {
  const merged = withExpressions(parseDictionary(readFileSync(target, "utf8")));
  writeFileSync(target, serializeDictionary(merged));
  console.log(`wrote ${merged.size} headwords`);
  process.exit();
}

const dir = mkdtempSync(join(tmpdir(), "lumiglot-dict-"));
try {
  const archive = join(dir, "dictionary.tar.xz");
  const response = await fetch(URL_ARCHIVE, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_ARCHIVE_BYTES) throw new Error("archive larger than expected");
  const sha512 = createHash("sha512").update(bytes).digest("hex");
  if (sha512 !== SHA512) throw new Error(`SHA-512 mismatch: got ${sha512}`);
  writeFileSync(archive, bytes);
  execFileSync("tar", ["-xf", archive, "-C", dir, "eng-spa/eng-spa.tei"]);
  const tei = join(dir, "eng-spa", "eng-spa.tei");
  const teiSha256 = createHash("sha256").update(readFileSync(tei)).digest("hex");
  if (teiSha256 !== TEI_SHA256) throw new Error(`TEI SHA-256 mismatch: got ${teiSha256}`);
  console.log("archive SHA-512 and TEI SHA-256 ok");

  const builder = new DictionaryBuilder(wanted);
  let entries = 0;
  const read = createTeiReader((entry) => {
    entries += 1;
    builder.add(entry);
  });
  for await (const line of createInterface({
    input: createReadStream(tei, "utf8"),
    crlfDelay: Infinity,
  }))
    read(line);
  const result = withExpressions(builder.result());
  writeFileSync(target, serializeDictionary(result));
  console.log(`read ${entries} entries, wrote ${result.size} headwords`);

  for (const top of [5_000, 10_000, 25_000]) {
    const lemmas = [...lemmaRank].filter(([, rank]) => rank <= top).map(([lemma]) => lemma);
    const covered = lemmas.filter((lemma) => result.has(lemma)).length;
    console.log(
      `lemmas in top ${top}: ${covered}/${lemmas.length} (${Math.round((100 * covered) / lemmas.length)} %)`,
    );
  }
  const mwe = [...expressions].filter((e) => result.has(e)).length;
  console.log(
    `expressions: ${mwe}/${expressions.size} (${Math.round((100 * mwe) / expressions.size)} %)`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}

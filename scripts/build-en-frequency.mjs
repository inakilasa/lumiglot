// Builds data/en/frequency-25k.txt from hermitdave/FrequencyWords `en_50k.txt` (see data/en/SOURCE.md).
// Usage: node scripts/build-en-frequency.mjs <path/to/en_50k.txt>
import { readFileSync, writeFileSync } from "node:fs";

const TOP = 25_000;
// Plain lowercase words, optionally with one apostrophe part ("don't", "i'm"); drops numbers, fragments ("two-").
const WORD = /^[a-z]+(?:'[a-z]+)?$/;

const source = process.argv[2];
if (!source) throw new Error("Pass the path to en_50k.txt");
const seen = new Set();
const words = [];
for (const line of readFileSync(source, "utf8").split("\n")) {
  const word = line.split(" ")[0]?.trim().toLowerCase() ?? "";
  if (!WORD.test(word) || seen.has(word)) continue;
  seen.add(word);
  words.push(word);
  if (words.length === TOP) break;
}
writeFileSync(new URL("../data/en/frequency-25k.txt", import.meta.url), `${words.join("\n")}\n`);
console.log(`wrote ${words.length} words`);

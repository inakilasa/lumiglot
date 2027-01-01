// Reads a FreeDict dictionary in dictd format (a text and an index of offsets) into our senses.
const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const HEAD = /^(.+?)(?: +\/.*\/)?(?: +<([^>]+)>)?$/;
const NUMBERED = /^\s*\d+\.(?:\s+|$)/;
const DANGLING = /\s*\d+\.$/;
const POS = { interjection: "intj", conjunction: "conj", preposition: "prep", pronoun: "pron" };
const SKIPPED_POS = /^(?:pn|prefix|suffix|symbol|propn)/;
const MAX_GLOSSES = 4;
const MAX_SENSES = 4;
const MAX_DEFINITION = 120;
const MAX_GLOSS = 60;

const number = (text) => [...text].reduce((sum, c) => sum * 64 + DIGITS.indexOf(c), 0);

/** The text of every entry, in file order. */
export function readEntries(body, index) {
  const spans = new Map();
  for (const line of index.split("\n")) {
    const [head, offset, size] = line.split("\t");
    if (!offset || !size || head.startsWith("00database")) continue;
    spans.set(number(offset), number(size));
  }
  return [...spans]
    .sort((a, b) => a[0] - b[0])
    .map(([offset, size]) => body.toString("utf8", offset, offset + size));
}

/** Meanings of one entry: a list of `{ glosses, definition }`, numbered or not. */
function readMeanings(lines) {
  const meanings = [];
  let expectsGloss = true;
  for (const raw of lines) {
    const numbered = NUMBERED.test(raw);
    let line = raw.replace(NUMBERED, "").trim();
    // "cita 2." : the number of the next meaning, which has no translation, ends this line.
    const dangling = DANGLING.test(line);
    line = line.replace(DANGLING, "").trim();
    if (numbered || meanings.length === 0) {
      meanings.push({ glosses: [], definition: undefined });
      expectsGloss = line !== "";
    }
    const last = meanings.at(-1);
    if (expectsGloss) last.glosses = splitGlosses(line);
    else if (line !== "") last.definition ??= line;
    expectsGloss = false;
    if (dangling) meanings.push({ glosses: [], definition: undefined });
  }
  return meanings.filter((m) => m.glosses.length > 0);
}

const splitGlosses = (line) =>
  line
    .split(/[,;] /)
    .map((g) => g.trim())
    .filter((g) => /\p{L}/u.test(g) && g.length <= MAX_GLOSS && !/[()[\]{}|=]/.test(g));

/** First gloss of every meaning, then the second ones, without repeats. */
function interleave(lists) {
  const out = new Map();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++)
    for (const list of lists) if (list[i]) out.set(list[i].toLowerCase(), list[i]);
  return [...out.values()];
}

const shorten = (text) =>
  text.length <= MAX_DEFINITION ? text : `${text.slice(0, MAX_DEFINITION - 1)}…`;

/** Mostly said as nouns, though they are infinitives too. */
const NOUNS_FIRST = new Set(["dîner", "déjeuner", "goûter", "souper"]);

/** "savoir", "rire": the verb goes before the noun made from it. */
function verbFirst(term, senses) {
  if (!/(?:er|ir|re)$/.test(term) || NOUNS_FIRST.has(term)) return senses;
  return [...senses].sort((a, b) => Number(b[0] === "v") - Number(a[0] === "v"));
}

/** Headword → senses by part of speech. Names, prefixes and symbols are dropped. */
export function toSenses(entries, normalize) {
  const byTerm = new Map();
  for (const entry of entries) {
    const [first, ...rest] = entry.split("\n").filter((line) => line.trim() !== "");
    const head = HEAD.exec(first ?? "");
    if (!head || /^\p{Lu}/u.test(head[1])) continue;
    const tag = (head[2] ?? "").split(",")[0].trim();
    // Function words carry only a gender, or nothing at all.
    const pos = /^(?:masc|fem|)$/.test(tag) ? (/[ ']/.test(head[1]) ? "phrase" : "word") : tag;
    if (SKIPPED_POS.test(pos)) continue;
    const meanings = readMeanings(rest);
    const glosses = interleave(meanings.map((m) => m.glosses)).slice(0, MAX_GLOSSES);
    if (glosses.length === 0) continue;
    const term = normalize(head[1]);
    const senses = byTerm.get(term) ?? [];
    const name = (POS[pos] ?? pos).slice(0, 20);
    const definition = meanings[0].definition;
    const same = senses.find((sense) => sense[0] === name);
    if (same) same[1] = interleave([same[1], glosses]).slice(0, MAX_GLOSSES);
    else if (senses.length < MAX_SENSES)
      senses.push([name, glosses, definition ? [shorten(definition)] : []]);
    byTerm.set(term, senses);
  }
  return new Map([...byTerm].map(([term, senses]) => [term, verbFirst(term, senses)]));
}

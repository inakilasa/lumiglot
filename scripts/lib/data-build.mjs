// What the scripts that build a language's data share: pinned downloads, our own TypeScript, and the
// meanings written by hand.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";

const root = new URL("../..", import.meta.url);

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

/** A file of packages/nlp/src. */
export const importNlp = (path) => import(new URL(`packages/nlp/src/${path}`, root).href);

/** Saves a pinned file in `dir`; any other content is refused. */
export async function download(source, dir, name) {
  const response = await fetch(source.url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== source.sha256) throw new Error(`${name}: SHA-256 mismatch, got ${sha256}`);
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
}

/** At every comma that is not inside brackets. */
export const splitMeanings = (text) => text.split(/,\s*(?![^()]*\))/).map((m) => m.trim());

/** `term = meaning, meaning` lines; `#` starts a comment. */
export function handWritten(path) {
  return readFileSync(new URL(path, root), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "" && !line.startsWith("#"))
    .map((line) => {
      const [term, meanings] = line.split(" = ");
      if (!term || !meanings) throw new Error(`${path}: odd line "${line}"`);
      return [term.trim(), splitMeanings(meanings)];
    });
}

/** "## B1 idiom" and the lines below it → "* B1 idiom|expression|expression", a line for each. */
export function expressionLines(path) {
  const groups = readFileSync(new URL(path, root), "utf8").split(/^## /m).slice(1);
  return groups
    .map((group) => {
      const [heading, ...lines] = group.split("\n").filter((line) => line.trim() !== "");
      return `* ${[heading, ...lines.map((line) => line.split(" = ")[0])].join("|")}\n`;
    })
    .join("");
}

/** Puts our own meanings in `entries`: expressions, and words as "part-of-speech:word". */
export function addHandWritten(entries, { expressions, words }) {
  for (const [term, glosses] of expressions)
    entries.set(term.toLowerCase(), [["phrase", glosses, []]]);
  const written = new Map();
  for (const [term, glosses] of handWritten(words)) {
    const [pos, word] = term.split(":");
    const old = (entries.get(word) ?? []).find((sense) => sense[0] === pos);
    written.set(word, [...(written.get(word) ?? []), [pos, glosses, old?.[2] ?? []]]);
  }
  for (const [word, senses] of written) {
    // The untagged sense of a function word is the same one, without its part of speech.
    const own = new Set([...senses.map(([pos]) => pos), "word"]);
    const others = (entries.get(word) ?? []).filter((sense) => !own.has(sense[0]));
    entries.set(word, [...senses, ...others].slice(0, 4));
  }
}

// Reads data/<pair>/expressions.txt: the meanings written by hand of a language's expressions.
import type { DictionarySense } from "./format";

const PARTS_OF_SPEECH: Readonly<Record<string, string>> = { "phrasal-verb": "v" };

/** "## category" starts a part, "# …" is a comment, "expression = meaning, meaning" an entry. */
export function parseExpressions(text: string): Map<string, DictionarySense> {
  const found = new Map<string, DictionarySense>();
  let pos = "phrase";
  for (const line of text.split("\n").map((l) => l.trim())) {
    if (line.startsWith("## ")) pos = PARTS_OF_SPEECH[line.slice(3)] ?? "phrase";
    if (line === "" || line.startsWith("#")) continue;
    const at = line.indexOf(" = ");
    const key = line.slice(0, Math.max(at, 0)).toLowerCase();
    const glosses = line
      .slice(at + 3)
      .split(",")
      .map((gloss) => gloss.trim())
      .filter((gloss) => gloss !== "");
    if (key === "" || glosses.length === 0) throw new Error(`not "expression = meaning": ${line}`);
    if (found.has(key)) throw new Error(`written twice: ${key}`);
    found.set(key, [pos, glosses, []]);
  }
  return found;
}

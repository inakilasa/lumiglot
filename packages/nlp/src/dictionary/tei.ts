// Reads a FreeDict TEI dictionary line by line (the file is 34 MB: never load it whole) and
// builds the filtered en→es dictionary of ADR-0005. Only plain string searches: linear time.
import type { DictionarySense } from "./format";

export interface TeiEntry {
  orth: string;
  pos: string;
  /** Spanish translations in file order, one list per translation group. */
  translations: string[][];
  /** First English definition, if any. */
  definition: string | undefined;
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-z]{2,5});/g, (whole, name: string) => {
    if (name.startsWith("#")) {
      const code =
        name[1] === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[name] ?? whole;
  });
}

/** Text between `<tag>` and `</tag>` on one line, or undefined. */
function inner(line: string, tag: string): string | undefined {
  const open = line.indexOf(`<${tag}>`);
  if (open < 0) return undefined;
  const start = open + tag.length + 2;
  const end = line.indexOf(`</${tag}>`, start);
  return end < 0 ? undefined : decodeEntities(line.slice(start, end)).trim();
}

/** Feeds TEI lines in; calls `onEntry` for every complete entry of the body. */
export function createTeiReader(onEntry: (entry: TeiEntry) => void): (line: string) => void {
  let inBody = false;
  let current: TeiEntry | undefined;
  let group: string[] | undefined;
  return (raw) => {
    const line = raw.trim();
    if (!inBody) {
      inBody = line.startsWith("<body");
      return;
    }
    if (line === "<entry>") {
      current = { orth: "", pos: "", translations: [], definition: undefined };
      group = undefined;
    } else if (current === undefined) {
      return;
    } else if (line === "</entry>") {
      onEntry(current);
      current = undefined;
    } else if (line.startsWith("<cit ")) {
      group = line.includes('xml:lang="es"') ? [] : undefined;
      if (group) current.translations.push(group);
    } else if (line.startsWith("<quote>")) {
      const quote = inner(line, "quote");
      if (group && quote) group.push(quote);
    } else if (line.startsWith("<orth>")) {
      current.orth ||= inner(line, "orth") ?? "";
    } else if (line.startsWith("<pos>")) {
      current.pos ||= inner(line, "pos") ?? "";
    } else if (line.startsWith("<def>")) {
      current.definition ??= inner(line, "def");
    }
  };
}

const POS_NAMES: Readonly<Record<string, string>> = {
  phraseologicalUnit: "phrase",
  interjection: "intj",
  preposition: "prep",
  numeral: "num",
  pronoun: "pron",
  conjunction: "conj",
  determiner: "det",
};
/** Names and word parts: not looked up by learners. */
const SKIPPED_POS = new Set(["pn", "prefix", "suffix", "symbol", ""]);
const MAX_GLOSSES = 4;
const MAX_SENSES = 4;
const MAX_DEFINITION = 120;

function shorten(definition: string): string {
  return definition.length <= MAX_DEFINITION
    ? definition
    : `${definition.slice(0, MAX_DEFINITION - 1)}…`;
}

/** Collects entries whose lowercase headword is in `wanted`, merged per headword and part of speech. */
export class DictionaryBuilder {
  private readonly byTerm = new Map<string, DictionarySense[]>();
  private readonly exact = new Set<string>();

  private readonly wanted: ReadonlySet<string>;

  constructor(wanted: ReadonlySet<string>) {
    this.wanted = wanted;
  }

  add(entry: TeiEntry): void {
    const term = entry.orth.toLowerCase();
    if (!this.wanted.has(term) || SKIPPED_POS.has(entry.pos)) return;
    // "March" (month) must not outrank or mix with "march": lowercase headwords win outright.
    const isExact = entry.orth === term;
    if (!isExact && this.exact.has(term)) return;
    if (isExact && !this.exact.has(term)) {
      this.exact.add(term);
      this.byTerm.delete(term);
    }
    const glosses = dedupe(entry.translations.flat());
    if (glosses.length === 0) return;
    const senses = this.byTerm.get(term) ?? [];
    const pos = POS_NAMES[entry.pos] ?? entry.pos.slice(0, 20);
    const known = senses.findIndex((s) => s[0] === pos);
    if (known >= 0) {
      const old = senses[known];
      if (old) {
        const merged = dedupe([...old[1], ...glosses]).slice(0, MAX_GLOSSES);
        senses[known] = [pos, merged, old[2].length > 0 ? old[2] : defOf(entry)];
      }
    } else if (senses.length < MAX_SENSES) {
      senses.push([pos, glosses.slice(0, MAX_GLOSSES), defOf(entry)]);
    }
    this.byTerm.set(term, senses);
  }

  result(): ReadonlyMap<string, readonly DictionarySense[]> {
    return this.byTerm;
  }
}

function defOf(entry: TeiEntry): string[] {
  return entry.definition ? [shorten(entry.definition)] : [];
}

function dedupe(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (value.length === 0 || value.length > 100 || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

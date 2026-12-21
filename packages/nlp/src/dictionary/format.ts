// Offline dictionary file format (ADR-0005): lemma → senses grouped by part of speech.
// The file is untrusted input at runtime (fetched asset), so everything is validated and capped.
import { z } from "zod";

/** Largest dictionary file the loader accepts, in characters (the shipped file is ~1.3 MB). */
export const MAX_DICTIONARY_CHARS = 6_000_000;
const MAX_LEMMAS = 60_000;
const MAX_ENTRIES_PER_LEMMA = 6;
const MAX_GLOSSES = 6;
const MAX_TEXT = 200;

const text = z.string().min(1).max(MAX_TEXT);

/** `[part of speech, Spanish glosses, English definition (0 or 1)]`. */
export type DictionarySense = readonly [
  pos: string,
  glosses: readonly string[],
  defs: readonly string[],
];

const senseSchema = z.tuple([
  z.string().min(1).max(20),
  z.array(text).max(MAX_GLOSSES),
  z.array(text).max(1),
]);

const fileSchema = z.object({
  format: z.literal(1),
  /** Lemma (lowercase) → senses. A plain record: converted to a Map so odd keys cannot hit prototypes. */
  entries: z.record(
    z.string().min(1).max(MAX_TEXT),
    z.array(senseSchema).min(1).max(MAX_ENTRIES_PER_LEMMA),
  ),
});

export type Dictionary = ReadonlyMap<string, readonly DictionarySense[]>;

/** Parses the JSON text of a dictionary file; throws on any violation. */
export function parseDictionary(json: string): Dictionary {
  if (json.length > MAX_DICTIONARY_CHARS) throw new Error("dictionary file too large");
  const file = fileSchema.parse(JSON.parse(json));
  const keys = Object.keys(file.entries);
  if (keys.length > MAX_LEMMAS) throw new Error("dictionary has too many entries");
  const map = new Map<string, readonly DictionarySense[]>();
  for (const key of keys) {
    const senses = file.entries[key];
    if (senses !== undefined) map.set(key, senses);
  }
  return map;
}

/** Entry for a lemma or expression (any case, spaces folded), or undefined. */
export function lookupDictionary(
  dictionary: Dictionary,
  term: string,
): readonly DictionarySense[] | undefined {
  return dictionary.get(term.trim().toLowerCase().split(/\s+/).join(" "));
}

/** Serializes entries (already in final shape) to the on-disk format, keys sorted for stable diffs. */
export function serializeDictionary(
  entries: ReadonlyMap<string, readonly DictionarySense[]>,
): string {
  const sorted = Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return `${JSON.stringify({ format: 1, entries: sorted })}\n`;
}

import type { SavedItem } from "@lumiglot/core";
import { ankiNote } from "./anki-csv";
import { collectionJson, DECK_ID, MODEL_ID, SCHEMA_SQL } from "./apkg/collection";
import { sha1 } from "./apkg/sha1";
import { type SqlValue, type TableSpec, writeSqlite } from "./apkg/sqlite-writer";
import { zipStore } from "./apkg/zip-store";

const FIELD_SEPARATOR = "\u001f";
const GUID_ALPHABET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&()*+,-./:;<=>?@[]^_`{|}~";
const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"' };

/** Plain text of one of our (already escaped) fields: what Anki sorts and checksums. */
function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#\d+|amp|lt|gt|quot);/g, (_, code: string) =>
      code.startsWith("#") ? String.fromCodePoint(Number(code.slice(1))) : (ENTITIES[code] ?? ""),
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Stable guid per saved item, so importing again updates the notes instead of duplicating. */
function guidOf(itemId: string): string {
  let n = new DataView(sha1(itemId).buffer).getBigUint64(0);
  let out = "";
  const base = BigInt(GUID_ALPHABET.length);
  while (n > 0n) {
    out += GUID_ALPHABET[Number(n % base)];
    n /= base;
  }
  return out;
}

function checksum(sortField: string): number {
  return new DataView(sha1(sortField).buffer).getUint32(0);
}

type Row = TableSpec["rows"][number];

/** Control characters (except tab and newline) become spaces; U+001F would split Anki fields. */
function clean(value: string): string {
  return Array.from(value, (char) => {
    const code = char.charCodeAt(0);
    return (code < 32 && code !== 9 && code !== 10) || code === 127 ? " " : char;
  }).join("");
}

function noteRow(item: SavedItem, id: number, seconds: number): Row {
  const note = ankiNote(item);
  const text = clean(note.text);
  const sort = plainText(text);
  const flds = [text, clean(note.backExtra)].join(FIELD_SEPARATOR);
  const tags = ` ${note.tags} `;
  return {
    rowid: id,
    values: [id, guidOf(item.id), MODEL_ID, seconds, -1, tags, flds, sort, checksum(sort), 0, ""],
  };
}

function cardRow(id: number, position: number, seconds: number): Row {
  return {
    rowid: id,
    values: [id, id, DECK_ID, 0, seconds, -1, 0, 0, position, 0, 0, 0, 0, 0, 0, 0, 0, ""],
  };
}

function tables(items: readonly SavedItem[], now: number): TableSpec[] {
  const seconds = Math.floor(now / 1000);
  const json = collectionJson(now);
  const crt = seconds - (seconds % 86400);
  const col: SqlValue[] = [
    1,
    crt,
    now,
    now,
    11,
    0,
    0,
    0,
    json.conf,
    json.models,
    json.decks,
    json.dconf,
    "{}",
  ];
  const notes = items.map((item, index) => noteRow(item, now + index, seconds));
  const cards = items.map((_, index) => cardRow(now + index, index + 1, seconds));
  const [colSql, notesSql, cardsSql, revlogSql, gravesSql] = SCHEMA_SQL;
  return [
    { name: "col", sql: colSql, rows: [{ rowid: 1, values: col }] },
    { name: "notes", sql: notesSql, rows: notes },
    { name: "cards", sql: cardsSql, rows: cards },
    { name: "revlog", sql: revlogSql, rows: [] },
    { name: "graves", sql: gravesSql, rows: [] },
  ];
}

/**
 * Saved items as an Anki package (.apkg, legacy schema 11): one Cloze note and one new card per
 * item, in the "Lumiglot" deck. Fields come from `ankiNote`, so untrusted text is HTML-escaped.
 * Importing twice updates the same notes (stable guids). `now` is ms since the epoch.
 */
export function savedItemsToApkg(
  items: readonly SavedItem[],
  now: number,
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  return zipStore([
    { name: "collection.anki2", data: writeSqlite(tables(items, now)) },
    { name: "media", data: encoder.encode("{}") },
  ]);
}

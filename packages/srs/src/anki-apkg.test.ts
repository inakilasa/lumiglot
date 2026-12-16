import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SavedItem } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { savedItemsToApkg } from "./anki-apkg";
import { sha1 } from "./apkg/sha1";
import { crc32 } from "./apkg/zip-store";

const item = (n: number, over: Partial<SavedItem> = {}): SavedItem => ({
  id: `id-${n}`,
  lang: "en",
  kind: "word",
  text: "rabbit",
  sentence: `Follow the White Rabbit ${n}.`,
  titleRef: { title: "Matrix" },
  timestampMs: 61_000,
  createdAt: 0,
  ...over,
});

/** Independent reader of a store-only zip: walks the central directory and checks every CRC. */
function unzip(zip: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const eocd = zip.length - 22;
  expect(view.getUint32(eocd, true)).toBe(0x06054b50);
  const count = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const files = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
    const dataStart = local + 30 + view.getUint16(local + 26, true);
    const data = zip.subarray(dataStart, dataStart + size);
    expect(crc32(data)).toBe(crc);
    files.set(name, data);
    at += 46 + nameLength;
  }
  return files;
}

function openDb(apkg: Uint8Array) {
  const dir = mkdtempSync(join(tmpdir(), "apkg-"));
  const path = join(dir, "collection.anki2");
  writeFileSync(path, unzip(apkg).get("collection.anki2") ?? new Uint8Array());
  const db = new DatabaseSync(path);
  return {
    db,
    done: () => {
      db.close();
      rmSync(dir, { recursive: true });
    },
  };
}

describe("savedItemsToApkg", () => {
  it("is a valid zip with the collection and media map", () => {
    const files = unzip(savedItemsToApkg([item(1)], 1_700_000_000_000));
    expect([...files.keys()]).toEqual(["collection.anki2", "media"]);
    expect(new TextDecoder().decode(files.get("media"))).toBe("{}");
  });

  it("holds a database that SQLite reads and passes its integrity check", () => {
    const { db, done } = openDb(savedItemsToApkg([item(1), item(2)], 1_700_000_000_000));
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
    const notes = db.prepare("SELECT flds, tags, guid FROM notes ORDER BY id").all();
    expect(notes).toHaveLength(2);
    expect(String(notes[0]?.flds)).toBe(
      "Follow the White {{c1::Rabbit}} 1.\u001f<b>rabbit</b><br>Matrix · 1:01",
    );
    expect(notes[0]?.tags).toBe(" lumiglot en ");
    expect(notes[0]?.guid).not.toBe(notes[1]?.guid);
    expect(db.prepare("SELECT count(*) AS n FROM cards").get()).toEqual({ n: 2 });
    const col = db.prepare("SELECT ver, models, decks FROM col").get();
    expect(col?.ver).toBe(11);
    expect(Object.keys(JSON.parse(String(col?.models)))).toHaveLength(1);
    expect(Object.keys(JSON.parse(String(col?.decks)))).toHaveLength(2);
    done();
  });

  it("escapes untrusted text and keeps unicode", () => {
    const evil = item(1, {
      text: "<img src=x onerror=1>",
      sentence: "Say <img src=x onerror=1> ñandú 🐇",
    });
    const { db, done } = openDb(savedItemsToApkg([evil], 1_700_000_000_000));
    const row = db.prepare("SELECT flds, sfld FROM notes").get();
    expect(String(row?.flds)).not.toContain("<img");
    expect(String(row?.flds)).toContain("ñandú 🐇");
    expect(row?.sfld).toContain("<img src=x onerror=1>");
    done();
  });

  it("spans many pages (interior nodes and overflow) without losing rows", () => {
    const long = "word ".repeat(900).trim();
    const items = Array.from({ length: 1500 }, (_, n) =>
      item(n, n === 7 ? { sentence: `${long} rabbit` } : {}),
    );
    const { db, done } = openDb(savedItemsToApkg(items, 1_700_000_000_000));
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
    expect(db.prepare("SELECT count(*) AS n FROM notes").get()).toEqual({ n: 1500 });
    expect(db.prepare("SELECT count(*) AS n FROM cards").get()).toEqual({ n: 1500 });
    const big = db
      .prepare("SELECT flds FROM notes WHERE guid = ?")
      .get(db.prepare("SELECT guid FROM notes ORDER BY id LIMIT 1 OFFSET 7").get()?.guid ?? "");
    expect(String(big?.flds)).toContain("{{c1::rabbit}}");
    expect(String(big?.flds).length).toBeGreaterThan(4500);
    done();
  });

  it("stays valid around interior-page boundaries and strips control characters", () => {
    for (const n of [2599, 2601, 2602, 2700]) {
      const items = Array.from({ length: n }, (_, i) =>
        item(i, { sentence: `Rabbit ${"x".repeat(250)} ${i}\u001f` }),
      );
      const { db, done } = openDb(savedItemsToApkg(items, 1_700_000_000_000));
      expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
      expect(db.prepare("SELECT count(*) AS n FROM notes").get()).toEqual({ n });
      const flds = String(db.prepare("SELECT flds FROM notes LIMIT 1").get()?.flds);
      expect(flds.split("\u001f")).toHaveLength(2);
      done();
    }
  });

  it("handles an empty list", () => {
    const { db, done } = openDb(savedItemsToApkg([], 1_700_000_000_000));
    expect(db.prepare("SELECT count(*) AS n FROM notes").get()).toEqual({ n: 0 });
    done();
  });

  it("is deterministic and re-imports the same guids", () => {
    const a = savedItemsToApkg([item(1)], 1_700_000_000_000);
    expect(savedItemsToApkg([item(1)], 1_700_000_000_000)).toEqual(a);
  });
});

describe("sha1", () => {
  it("matches known vectors", () => {
    const hex = (text: string) =>
      [...sha1(text)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    expect(hex("abc")).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(hex("")).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
  });
});

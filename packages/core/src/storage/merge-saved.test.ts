import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";
import { type LumiglotDb, openDb } from "./db";
import {
  completeSaved,
  MAX_IMPORT_WORDS,
  mergeSaved,
  parseWordsFile,
  previewMerge,
  TooManyWordsError,
  WordsFileError,
} from "./merge-saved";
import type { SavedItem } from "./schema";

const opened: LumiglotDb[] = [];
const open = () => {
  const db = openDb({ indexedDB: new IDBFactory(), IDBKeyRange }, "t");
  opened.push(db);
  return db;
};
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

const item = (id: string, extra: Partial<SavedItem> = {}): SavedItem => ({
  id,
  lang: "en",
  kind: "word",
  text: id,
  sentence: `The ${id}.`,
  createdAt: 10,
  ...extra,
});
const file = (saved: unknown[], more: Record<string, unknown[]> = {}) => ({
  format: "lumiglot-backup",
  version: 1,
  exportedAt: 1,
  tables: { saved, ...more },
});

describe("parseWordsFile", () => {
  it("keeps valid words, counts unreadable ones and repeated ids once", () => {
    const parsed = parseWordsFile(file([item("a"), item("a"), { id: "x" }, 5, item("b")]));
    expect(parsed.items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(parsed.unreadable).toBe(2);
    expect(parsed.hasOtherData).toBe(false);
  });

  it("says a full backup has other data, and never uses it", () => {
    const parsed = parseWordsFile(file([item("a")], { cards: [{ any: 1 }], tracks: [] }));
    expect(parsed.hasOtherData).toBe(true);
    expect(parsed.items).toHaveLength(1);
  });

  it("refuses anything that is not our format or is too big", () => {
    for (const bad of [null, "x", [], { format: "other" }, { ...file([]), version: 2 }])
      expect(() => parseWordsFile(bad)).toThrow(WordsFileError);
    expect(() => parseWordsFile(file(new Array(MAX_IMPORT_WORDS + 1).fill(0)))).toThrow(
      WordsFileError,
    );
  });

  it("ignores prototype keys and extra fields", () => {
    const hostile = JSON.parse(
      '{"format":"lumiglot-backup","version":1,"__proto__":{"polluted":1},"tables":{"saved":[{"id":"a","lang":"en","kind":"word","text":"a","sentence":"s","createdAt":1,"__proto__":{"polluted":1},"constructor":{"x":1}}]}}',
    );
    const parsed = parseWordsFile(hostile);
    expect(Object.keys(parsed.items[0] ?? {}).sort()).toEqual(
      ["createdAt", "id", "kind", "lang", "sentence", "text"].sort(),
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("completeSaved", () => {
  it("fills only what is missing and keeps the rest", () => {
    const mine = item("a", { createdAt: 5, sentence: "Mine." });
    const theirs = item("a", {
      note: "n",
      titleRef: { title: "T" },
      timestampMs: 9,
      sentence: "Theirs.",
      createdAt: 99,
    });
    expect(completeSaved(mine, theirs)).toEqual({
      ...mine,
      note: "n",
      titleRef: { title: "T" },
      timestampMs: 9,
    });
  });

  it("never overwrites a note or title the learner has", () => {
    const mine = item("a", {
      note: "mine",
      titleRef: { title: "M" },
      timestampMs: 1,
    });
    expect(
      completeSaved(mine, item("a", { note: "x", titleRef: { title: "X" }, timestampMs: 2 })),
    ).toBe(undefined);
  });
});

describe("mergeSaved", () => {
  it("adds new words, keeps the review state, and is a no-op the second time", async () => {
    const db = open();
    await db.saved.put(item("a", { createdAt: 5 }));
    const card = {
      id: "a",
      due: 1,
      stability: 2,
      difficulty: 3,
      reps: 4,
      lapses: 0,
      state: "review" as const,
    };
    await db.cards.put(card);
    await db.lexemes.put({
      id: "en:a",
      lang: "en",
      lemma: "a",
      status: "known",
      evidence: 1,
      updatedAt: 1,
    });
    const words = [item("a", { note: "n", createdAt: 99 }), item("b")];

    expect((await previewMerge(db, words)).toAdd.map((i) => i.id)).toEqual(["b"]);
    expect(await db.saved.count()).toBe(1); // preview wrote nothing

    const first = await mergeSaved(db, words);
    expect([first.toAdd.length, first.alreadySaved, first.toComplete.length]).toEqual([1, 1, 1]);
    expect(await db.saved.get("a")).toMatchObject({ createdAt: 5, note: "n" });
    expect(await db.cards.get("a")).toEqual(card);
    expect((await db.lexemes.get("en:a"))?.status).toBe("known");

    const snapshot = await db.saved.toArray();
    const second = await mergeSaved(db, words);
    expect([second.toAdd.length, second.toComplete.length, second.alreadySaved]).toEqual([0, 0, 2]);
    expect(await db.saved.toArray()).toEqual(snapshot);
  });

  it("leaves a stored row it cannot read alone, and keeps unknown fields of completed rows", async () => {
    const db = open();
    await db.saved.put({ ...item("bad"), lang: "<b>" } as SavedItem);
    await db.saved.put({ ...item("ok"), future: 1 } as SavedItem);
    const plan = await mergeSaved(db, [item("bad", { note: "n" }), item("ok", { note: "n" })]);
    expect(plan.toAdd).toEqual([]);
    expect(await db.saved.get("bad")).toMatchObject({ lang: "<b>" });
    expect(await db.saved.get("ok")).toMatchObject({ future: 1, note: "n" });
  });

  it("writes nothing when the total would be too big", async () => {
    const db = open();
    await db.saved.put(item("a"));
    const words = [item("b"), item("c")];
    await expect(mergeSaved(db, words, 2)).rejects.toThrow(TooManyWordsError);
    expect(await db.saved.count()).toBe(1);
    expect((await mergeSaved(db, words, 3)).toAdd).toHaveLength(2); // exactly at the limit
  });
});

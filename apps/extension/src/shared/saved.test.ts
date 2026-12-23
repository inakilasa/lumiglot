import { importBackup, openDb, parseBackup } from "@lumiglot/core";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";

const store: Record<string, unknown> = {};
vi.mock("wxt/browser", () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: store[key] }),
        set: async (items: Record<string, unknown>) => void Object.assign(store, items),
        remove: async (key: string) => void delete store[key],
      },
    },
  },
}));

const { buildBackup, clearSaved, MAX_SAVED, parseSaved, readSaved, saveWord } = await import(
  "./saved"
);

const request = {
  lang: "en",
  kind: "word" as const,
  text: "tomorrow",
  sentence: "We talk tomorrow.",
};

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
});

describe("saved words", () => {
  it("keeps one record for the same word in the same line, and one per line", async () => {
    await saveWord(request, 1);
    await saveWord(request, 2);
    await saveWord({ ...request, sentence: "Another line." }, 3);
    expect(await readSaved()).toHaveLength(2);
  });

  it("two saves at once do not lose each other", async () => {
    await Promise.all(
      ["one", "two", "three", "four"].map((text) => saveWord({ ...request, text })),
    );
    expect(await readSaved()).toHaveLength(4);
  });

  it("skips records that are not valid and survives garbage", () => {
    expect(parseSaved("nope")).toEqual([]);
    expect(parseSaved([{ id: 1 }, null])).toEqual([]);
  });

  it("refuses an empty word and does not store it", async () => {
    await expect(saveWord({ ...request, text: "  " })).rejects.toThrow();
    expect(await readSaved()).toEqual([]);
  });

  it("keeps records it cannot read when saving another word", async () => {
    store.saved = [{ id: "future:1", kind: "something-new" }];
    await saveWord(request, 1);
    expect(store.saved as unknown[]).toHaveLength(2);
    expect(await readSaved()).toHaveLength(1);
  });

  it("clears everything", async () => {
    await saveWord(request);
    await clearSaved();
    expect(await readSaved()).toEqual([]);
  });

  it("stays below what the app's backup accepts", () => {
    expect(MAX_SAVED).toBeLessThanOrEqual(50_000);
  });
});

describe("the export file", () => {
  it("is accepted by the app's backup reader and import", async () => {
    await saveWord(request, 5);
    await saveWord({ ...request, text: "late", title: "A film", timestampMs: 4_000 }, 6);
    const file = JSON.parse(JSON.stringify(buildBackup(await readSaved(), 10)));
    expect(parseBackup(file).tables.saved).toHaveLength(2);
    const db = openDb({ indexedDB: new IDBFactory(), IDBKeyRange }, "t");
    expect(await importBackup(db, file)).toBe(2);
    expect((await db.saved.toArray()).map((s) => s.text).sort()).toEqual(["late", "tomorrow"]);
    db.close();
  });

  it("an empty list is a valid backup too", () => {
    expect(parseBackup(buildBackup([], 1)).tables.saved).toEqual([]);
  });
});

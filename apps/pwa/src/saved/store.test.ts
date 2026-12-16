import { openDb } from "@lumiglot/core";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { listSaved, removeSaved, saveItem } from "./store";

const freshDb = () => openDb({ indexedDB: new IDBFactory(), IDBKeyRange });
const rabbit = {
  lang: "en",
  kind: "word" as const,
  text: "rabbit",
  sentence: "Follow the rabbit.",
};

describe("saved words", () => {
  it("lists newest first and keeps one record per word and line", async () => {
    const db = freshDb();
    await saveItem(db, rabbit, 1);
    await saveItem(db, { ...rabbit, text: "follow" }, 2);
    await saveItem(db, { ...rabbit, text: "Rabbit" }, 3);
    // Re-saving refreshes the record and moves it to the top.
    expect((await listSaved(db)).map((item) => [item.text, item.createdAt])).toEqual([
      ["Rabbit", 3],
      ["follow", 2],
    ]);
  });

  it("removes an item and skips invalid stored rows", async () => {
    const db = freshDb();
    const item = await saveItem(db, rabbit, 1);
    await db.saved.put({ ...item, id: "bad", lang: "<b>" });
    expect((await listSaved(db)).map((saved) => saved.id)).toEqual([item.id]);
    await removeSaved(db, item.id);
    expect(await listSaved(db)).toEqual([]);
  });
});

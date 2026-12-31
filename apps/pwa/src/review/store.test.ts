import { openDb, type SavedItem } from "@lumiglot/core";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { answerCard, clozeSentence, listDue } from "./store";

const NOW = Date.UTC(2026, 11, 16, 12);
const freshDb = () => openDb({ indexedDB: new IDBFactory(), IDBKeyRange });
const item = (id: string, over: Partial<SavedItem> = {}): SavedItem => ({
  id,
  lang: "en",
  kind: "word",
  text: "Wake",
  sentence: "Wake up, Neo...",
  createdAt: 1,
  ...over,
});

describe("clozeSentence", () => {
  it("hides the text case-insensitively and keeps the rest", () => {
    expect(clozeSentence(item("a"))).toBe("_____ up, Neo...");
    expect(clozeSentence(item("a", { text: "up" }))).toBe("Wake _____, Neo...");
  });
  it("hides the whole word, not the same letters inside another", () => {
    const line = { text: "he", sentence: "The day he left" };
    expect(clozeSentence(item("a", line))).toBe("The day _____ left");
  });
  it("returns the line unchanged when the text is not in it", () => {
    expect(clozeSentence(item("a", { text: "zzz" }))).toBe("Wake up, Neo...");
  });
});

describe("review queue", () => {
  it("lists saved items without a card as due", async () => {
    const db = freshDb();
    await db.saved.bulkPut([item("a"), item("b", { text: "up" })]);
    expect((await listDue(db, NOW)).map((d) => d.item.id).sort()).toEqual(["a", "b"]);
  });

  it("answering schedules the card out of the queue and updates the word model", async () => {
    const db = freshDb();
    await db.saved.put(item("a"));
    const [first] = await listDue(db, NOW);
    const next = await answerCard(db, first!, 3, NOW);
    expect(next.due).toBeGreaterThan(NOW);
    expect(await listDue(db, NOW)).toEqual([]);
    expect((await listDue(db, next.due)).length).toBe(1);
    expect((await db.lexemes.get("en:wake"))?.status).toBe("learning");
  });

  it("a failed answer puts the word back in learning", async () => {
    const db = freshDb();
    await db.saved.put(item("a"));
    const [first] = await listDue(db, NOW);
    await answerCard(db, first!, 1, NOW);
    expect((await db.lexemes.get("en:wake"))?.status).toBe("learning");
  });

  it("phrases do not create lexemes", async () => {
    const db = freshDb();
    await db.saved.put(item("p", { kind: "phrase", text: "wake up" }));
    const [first] = await listDue(db, NOW);
    await answerCard(db, first!, 3, NOW);
    expect(await db.lexemes.count()).toBe(0);
  });

  it("caps the sitting and treats a corrupt card as new", async () => {
    const db = freshDb();
    await db.saved.bulkPut([item("a"), item("b", { text: "up" })]);
    await db.cards.put({ id: "a", due: "oops" } as never);
    expect((await listDue(db, NOW, 1)).length).toBe(1);
    expect((await listDue(db, NOW)).length).toBe(2);
  });
});

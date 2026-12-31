import { openDb, type StoredTrack } from "@lumiglot/core";
import { englishPack, parseDictionary, parseFrequencyList } from "@lumiglot/nlp";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { answerQuiz, chapterItems, learnKeyWord, loadKeyWords, markKnown } from "./store";

const NOW = Date.UTC(2026, 11, 31, 12);
const freshDb = () => openDb({ indexedDB: new IDBFactory(), IDBKeyRange });
const filler = Array.from({ length: 5000 }, (_, i) => `x${i}`);
const pack = englishPack(parseFrequencyList(["the", ...filler, "storm", "harbour"].join("\n")));
const dictionary = parseDictionary(
  JSON.stringify({
    format: 1,
    entries: { storm: [["n", ["tormenta"], []]], harbour: [["n", ["puerto"], []]] },
  }),
);
const track: StoredTrack = {
  id: "t",
  lang: "en",
  source: { provider: "manual", ref: "a.srt" },
  title: "Lost  · S01E01 · Pilot",
  createdAt: 1,
  cues: ["The storms.", "The harbour."].map((text, i) => ({
    id: `${i}`,
    startMs: i * 1000,
    endMs: i * 1000 + 900,
    text,
  })),
};

describe("chapter store", () => {
  it("offers new words, and neither saved nor known ones again", async () => {
    const db = freshDb();
    const load = () => loadKeyWords(db, track, pack, dictionary, "A2");
    const words = await load();
    expect(words.map((w) => w.key)).toEqual(["storm", "harbour"]);
    await learnKeyWord(db, track, words[0]!); // saved as said: "storms"
    expect((await load()).map((w) => w.key)).toEqual(["harbour"]);
    await markKnown(db, "en", "harbour", NOW);
    expect(await load()).toEqual([]);
    expect(await db.lexemes.get("en:harbour")).toMatchObject({ status: "known", explicit: true });
  });

  it("finds what was saved from this chapter only", async () => {
    const db = freshDb();
    const [storm, harbour] = await loadKeyWords(db, track, pack, dictionary, "A2");
    await learnKeyWord(db, track, storm!);
    await learnKeyWord(db, { ...track, title: "Lost · S01E02" }, harbour!);
    expect((await chapterItems(db, track)).map((i) => i.text)).toEqual(["storms"]);
    expect(await chapterItems(db, { lang: "en" })).toEqual([]);
  });

  it("a quiz answer moves a due card once; before its day it changes nothing", async () => {
    const db = freshDb();
    const [storm] = await loadKeyWords(db, track, pack, dictionary, "A2");
    const item = await learnKeyWord(db, track, storm!);
    expect(await answerQuiz(db, item, true, NOW)).toBe(true);
    const card = await db.cards.get(item.id);
    expect(card?.due).toBeGreaterThan(NOW);
    expect(await answerQuiz(db, item, false, NOW)).toBe(false);
    expect(await db.cards.get(item.id)).toEqual(card);
  });
});

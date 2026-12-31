import { openDb, recordWatch, type StoredTrack } from "@lumiglot/core";
import { englishPack, parseDictionary, parseFrequencyList } from "@lumiglot/nlp";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import {
  answerQuiz,
  chapterItems,
  learnKeyWord,
  loadKeyWords,
  markKnown,
  storedTrackOf,
} from "./store";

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

  it("leaves an unreadable word row alone", async () => {
    const db = freshDb();
    const odd = { id: "en:storm", lang: "en", lemma: "storm", status: "from-the-future" };
    await db.lexemes.put(odd as never);
    await markKnown(db, "en", "storm", NOW);
    expect(await db.lexemes.get("en:storm")).toEqual(odd);
  });

  it("finds the subtitles of a catalogue title only when they are on the device", async () => {
    const db = freshDb();
    const title = { providerId: "tmdb", catalogId: "4607" };
    expect(await storedTrackOf(db, title)).toBeNull();
    await db.tracks.put(track);
    const episode = { season: 1, number: 1, title: "Pilot" };
    const watched = { ...title, kind: "series" as const, title: "Lost", episode };
    await recordWatch(db, { ...watched, lang: "en", trackId: track.id }, NOW);
    expect((await storedTrackOf(db, title))?.id).toBe("t");
    expect((await storedTrackOf(db, { ...title, episode }))?.id).toBe("t");
    expect(await storedTrackOf(db, { ...title, episode: { season: 1, number: 2 } })).toBeNull();
    expect(await storedTrackOf(db, { ...title, catalogId: "1" })).toBeNull();
  });
});

import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";
import { exportBackup, importBackup, parseBackup } from "./backup";
import { type LumiglotDb, openDb, SCHEMA_VERSIONS } from "./db";
import {
  clearHistory,
  historyId,
  listHistory,
  recordWatch,
  removeHistoryEntry,
  restoreHistoryEntry,
  savePosition,
  savePoster,
} from "./history";
import { HISTORY_LIMIT, type HistoryInput, historyEntrySchema } from "./history-schema";

const backend = () => ({ indexedDB: new IDBFactory(), IDBKeyRange });
const opened: Dexie[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});
const open = (b = backend(), name = "t"): LumiglotDb => {
  const db = openDb(b, name);
  opened.push(db);
  return db;
};

const movie: HistoryInput = {
  kind: "movie",
  providerId: "tmdb",
  catalogId: "603",
  imdbId: "tt0133093",
  title: "The Matrix",
  year: 1999,
  runtimeMin: 136,
  lang: "en",
  trackId: "abc",
  candidate: {
    providerId: "opensubtitles",
    id: "9",
    lang: "en",
    release: "Matrix.1080p",
    format: "srt",
  },
};

describe("history table", () => {
  it("keeps one entry per film and moves it to the top when opened again", async () => {
    const db = open();
    await recordWatch(db, movie, 100);
    await recordWatch(db, { ...movie, title: "Other", catalogId: "1", trackId: "x" }, 200);
    await recordWatch(db, { ...movie, trackId: "def" }, 300);
    const list = await listHistory(db);
    expect(list.map((e) => e.title)).toEqual(["The Matrix", "Other"]);
    expect(list[0]).toMatchObject({ trackId: "def", lastOpenedAt: 300 });
  });

  it("keeps one entry per series pointing at its latest episode", async () => {
    const db = open();
    const series: HistoryInput = {
      ...movie,
      kind: "series",
      catalogId: "1396",
      title: "Breaking Bad",
    };
    await recordWatch(db, { ...series, episode: { season: 1, number: 1, title: "Pilot" } }, 1);
    await recordWatch(db, { ...series, episode: { season: 1, number: 2, title: "Cat's" } }, 2);
    const list = await listHistory(db);
    expect(list).toHaveLength(1);
    expect(list[0]?.episode?.number).toBe(2);
  });

  it("files without a catalog title are keyed by track and carry their name", async () => {
    const db = open();
    await recordWatch(db, { kind: "file", title: "mi-pelicula.srt", lang: "es", trackId: "t1" }, 5);
    expect((await listHistory(db))[0]).toMatchObject({ id: "file:t1", title: "mi-pelicula.srt" });
    expect(historyId({ kind: "movie", trackId: "z" })).toBe("file:z");
  });

  it("a position is saved without changing the order; a fresh open clears it", async () => {
    const db = open();
    await recordWatch(db, movie, 100);
    await savePosition(db, historyId(movie), 61_234.6);
    expect((await listHistory(db))[0]).toMatchObject({ positionMs: 61_235, lastOpenedAt: 100 });
    await recordWatch(db, movie, 200);
    expect((await listHistory(db))[0]?.positionMs).toBeUndefined();
    await expect(savePosition(db, "nobody", 5)).resolves.toBeUndefined();
  });

  it("keeps the position when the same film is reopened with other subtitles, if asked", async () => {
    const db = open();
    await recordWatch(db, movie, 100);
    await savePosition(db, historyId(movie), 70_000);
    await recordWatch(db, { ...movie, trackId: "other" }, 200, { keepPosition: true });
    expect((await listHistory(db))[0]).toMatchObject({ trackId: "other", positionMs: 70_000 });
  });

  it("restores a removed entry, refusing a malformed one", async () => {
    const db = open();
    const entry = await recordWatch(db, movie, 100);
    await removeHistoryEntry(db, entry.id);
    await restoreHistoryEntry(db, entry);
    expect(await listHistory(db)).toHaveLength(1);
    await expect(restoreHistoryEntry(db, { id: "x" })).rejects.toThrow();
  });

  it("drops the oldest beyond the limit", async () => {
    const db = open();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++)
      await recordWatch(db, { ...movie, catalogId: String(i + 1), title: `T${i}` }, i + 1);
    const list = await listHistory(db);
    expect(list).toHaveLength(HISTORY_LIMIT);
    expect(list[0]?.title).toBe(`T${HISTORY_LIMIT + 4}`);
    expect(list.at(-1)?.title).toBe("T5");
  });

  it("removing or clearing touches no saved subtitle track", async () => {
    const db = open();
    await db.tracks.put({
      id: "abc",
      lang: "en",
      source: { provider: "opensubtitles", ref: "9" },
      cues: [{ id: "c1", startMs: 0, endMs: 1000, text: "Hi" }],
      createdAt: 1,
    });
    await recordWatch(db, movie, 1);
    await recordWatch(db, { ...movie, catalogId: "2", title: "B" }, 2);
    await removeHistoryEntry(db, historyId(movie));
    expect(await listHistory(db)).toHaveLength(1);
    await clearHistory(db);
    expect(await listHistory(db)).toHaveLength(0);
    expect(await db.tracks.count()).toBe(1);
  });

  it("skips rows that fail validation", async () => {
    const db = open();
    await recordWatch(db, movie, 1);
    await db.history.put({ id: "bad", kind: "movie", title: 5 } as never);
    expect(await listHistory(db)).toHaveLength(1);
  });

  it("bounds every text field", () => {
    const base = { ...movie, id: "x", lastOpenedAt: 1 };
    expect(historyEntrySchema.safeParse(base).success).toBe(true);
    expect(historyEntrySchema.safeParse({ ...base, title: "a".repeat(301) }).success).toBe(false);
    expect(historyEntrySchema.safeParse({ ...base, positionMs: -1 }).success).toBe(false);
    expect(historyEntrySchema.safeParse({ ...base, lang: "<b>" }).success).toBe(false);
  });
});

describe("upgrade from schema version 1", () => {
  it("loses nothing when a version 1 database is opened with the current schema", async () => {
    const b = backend();
    const old = new Dexie("legacy", b);
    old.version(1).stores(SCHEMA_VERSIONS[0]?.stores ?? {});
    const rows = {
      profiles: [
        {
          id: "me",
          targetLang: "en",
          nativeLang: "es",
          cefr: "B1",
          priorities: ["idiom"],
          display: { bilingual: true, fontScale: 1.1 },
        },
      ],
      lexemes: [
        {
          id: "en:give up",
          lang: "en",
          lemma: "give up",
          status: "learning",
          evidence: 3,
          updatedAt: 10,
        },
      ],
      saved: [
        {
          id: "s1",
          lang: "en",
          kind: "phrase",
          text: "give up",
          sentence: "Don't give up.",
          titleRef: { title: "Demo" },
          createdAt: 5,
        },
      ],
      cards: [
        { id: "s1", due: 99, stability: 1, difficulty: 2, reps: 1, lapses: 0, state: "review" },
      ],
      tracks: [
        {
          id: "h1",
          lang: "en",
          source: { provider: "opensubtitles", ref: "7" },
          title: "Demo · S01E01",
          cues: [{ id: "c1", startMs: 0, endMs: 900, text: "Hello" }],
          createdAt: 4,
        },
      ],
      analyses: [
        {
          id: "h1:1:B1",
          trackId: "h1",
          promptVersion: 1,
          level: "B1",
          data: { a: [1] },
          createdAt: 6,
        },
      ],
    };
    for (const [name, list] of Object.entries(rows)) await old.table(name).bulkPut(list);
    old.close();

    const db = open(b, "legacy");
    for (const [name, list] of Object.entries(rows))
      expect(await db.table(name).toArray()).toEqual(list);
    expect(await db.history.count()).toBe(0);
    await recordWatch(db, movie, 1);
    expect(await listHistory(db)).toHaveLength(1);
  });
});

describe("posters of titles saved without one", () => {
  it("saves it without touching the rest, and keeps it when the title is opened again", async () => {
    const db = open();
    const { id } = await recordWatch(db, movie, 7);
    await savePoster(db, id, "/found.jpg");
    expect(await listHistory(db)).toMatchObject([{ poster: "/found.jpg", lastOpenedAt: 7 }]);
    await recordWatch(db, movie, 8);
    expect(await listHistory(db)).toMatchObject([{ poster: "/found.jpg", lastOpenedAt: 8 }]);
  });

  it("refuses anything that is not a poster path, and never brings back a removed title", async () => {
    const db = open();
    const { id } = await recordWatch(db, movie, 7);
    await expect(savePoster(db, id, "https://example.com/x.jpg")).rejects.toThrow();
    await savePoster(db, "tmdb:movie:999", "/found.jpg");
    expect(await listHistory(db)).toHaveLength(1);
  });
});

describe("history in backups", () => {
  it("round-trips and an old backup without history is still importable", async () => {
    const db = open();
    await recordWatch(db, movie, 7);
    const backup = await exportBackup(db, () => 1);
    expect(backup.tables.history).toHaveLength(1);
    const db2 = open(backend(), "two");
    await importBackup(db2, JSON.parse(JSON.stringify(backup)));
    expect(await listHistory(db2)).toHaveLength(1);

    const { history: _drop, ...tables } = backup.tables;
    const old = { ...backup, tables };
    expect(parseBackup(old).tables.history).toEqual([]);
    await importBackup(db2, old);
    expect(await listHistory(db2)).toHaveLength(0);
  });

  it("refuses hostile history and leaves the data alone", async () => {
    const db = open();
    await recordWatch(db, movie, 7);
    const backup = await exportBackup(db, () => 1);
    const entry = backup.tables.history[0];
    const hostile = (history: unknown[]) => ({ ...backup, tables: { ...backup.tables, history } });
    expect(() => parseBackup(hostile([{ ...entry, title: "x".repeat(10_000) }]))).toThrow();
    expect(() => parseBackup(hostile([entry, entry]))).toThrow();
    expect(() =>
      parseBackup(
        hostile(Array.from({ length: HISTORY_LIMIT + 1 }, (_, i) => ({ ...entry, id: `i${i}` }))),
      ),
    ).toThrow();
    await expect(importBackup(db, hostile([{ nope: 1 }]))).rejects.toThrow();
    expect(await listHistory(db)).toHaveLength(1);
  });
});

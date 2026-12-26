import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import * as fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { type Backup, BackupError, exportBackup, importBackup, parseBackup, wipe } from "./backup";
import { type LumiglotDb, openDb, SCHEMA_VERSIONS } from "./db";
import { JSON_LIMITS } from "./json-value";
import { addStats, clearStats, listStats } from "./stats";

const open = (): LumiglotDb => openDb({ indexedDB: new IDBFactory(), IDBKeyRange }, "test");
const now = () => 1_700_000_000_000;
const opened: LumiglotDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function seed(db: LumiglotDb): Promise<void> {
  await db.profiles.put({
    id: "me",
    targetLang: "en",
    nativeLang: "es",
    cefr: "B1",
    priorities: ["phrasal-verb", "idiom"],
    display: { bilingual: true, fontScale: 1.2 },
  });
  await db.lexemes.bulkPut([
    {
      id: "en:give up",
      lang: "en",
      lemma: "give up",
      status: "learning",
      evidence: 3,
      updatedAt: 10,
    },
    // "explicit" is optional (M4-T4): rows without it, from older versions, stay valid.
    {
      id: "en:the",
      lang: "en",
      lemma: "the",
      status: "known",
      evidence: 99,
      explicit: true,
      updatedAt: 11,
    },
  ]);
  await db.saved.put({
    id: "s1",
    lang: "en",
    kind: "phrase",
    text: "give up",
    sentence: "Don't give up now.",
    titleRef: { title: "Demo", season: 1, episode: 2 },
    timestampMs: 63_000,
    createdAt: 12,
  });
  await db.cards.put({
    id: "s1",
    due: 20,
    stability: 1.5,
    difficulty: 5,
    reps: 1,
    lapses: 0,
    state: "learning",
  });
  await db.tracks.put({
    id: "hash1",
    lang: "en",
    source: { provider: "upload", ref: "demo.srt" },
    cues: [{ id: "1", startMs: 0, endMs: 1000, text: "<b>not html</b>" }],
    createdAt: 13,
  });
  await db.analyses.put({
    id: "hash1:1:B1",
    trackId: "hash1",
    promptVersion: 1,
    level: "B1",
    data: { stops: [{ atMs: 1000, recap: "x" }] },
    createdAt: 14,
  });
}

describe("storage backup", () => {
  it("export → wipe → import restores identical data", async () => {
    const db = open();
    opened.push(db);
    await seed(db);
    const before = await exportBackup(db, now);
    await wipe(db);
    expect((await exportBackup(db, now)).tables.saved).toEqual([]);
    const count = await importBackup(db, JSON.parse(JSON.stringify(before)));
    expect(count).toBe(7);
    expect(await exportBackup(db, now)).toEqual(before);
  });

  it("restores into a brand-new database (another device)", async () => {
    const source = open();
    const target = open();
    opened.push(source, target);
    await seed(source);
    const backup = await exportBackup(source, now);
    await importBackup(target, backup);
    expect(await exportBackup(target, now)).toEqual(backup);
  });

  it("rejects an invalid backup without touching existing data", async () => {
    const db = open();
    opened.push(db);
    await seed(db);
    const before = await exportBackup(db, now);
    const broken = structuredClone(before) as unknown as {
      tables: { lexemes: { status: string }[] };
    };
    (broken.tables.lexemes[0] as { status: string }).status = "hacked";
    await expect(importBackup(db, broken)).rejects.toThrow();
    await expect(importBackup(db, { format: "other" })).rejects.toThrow();
    await expect(importBackup(db, "not json at all")).rejects.toThrow();
    expect(await exportBackup(db, now)).toEqual(before);
  });

  it("never accepts arbitrary JSON as a backup (property)", async () => {
    const db = open();
    opened.push(db);
    await fc.assert(
      fc.property(fc.jsonValue(), async (value) => {
        await expect(importBackup(db, value)).rejects.toThrow();
      }),
      { numRuns: 50 },
    );
  });
});

describe("hostile backups", () => {
  async function seededBackup() {
    const db = open();
    opened.push(db);
    await seed(db);
    return { db, backup: structuredClone(await exportBackup(db, now)) };
  }

  it.each([
    [
      "deep analysis data",
      (b: Backup) => {
        let deep: unknown = 1;
        for (let i = 0; i < 10_000; i++) deep = [deep];
        (b.tables.analyses[0] as { data: unknown }).data = deep;
      },
    ],
    [
      "huge analysis data",
      (b: Backup) => {
        (b.tables.analyses[0] as { data: unknown }).data = "x".repeat(JSON_LIMITS.maxChars + 1);
      },
    ],
    [
      "__proto__ key",
      (b: Backup) => {
        (b.tables.analyses[0] as { data: unknown }).data = JSON.parse(
          '{"__proto__": {"polluted": true}}',
        );
      },
    ],
    [
      "duplicate ids",
      (b: Backup) => {
        b.tables.lexemes.push({ ...(b.tables.lexemes[0] as Backup["tables"]["lexemes"][number]) });
      },
    ],
    [
      "card without saved item",
      (b: Backup) => {
        b.tables.saved = [];
      },
    ],
    [
      "analysis without track",
      (b: Backup) => {
        b.tables.tracks = [];
      },
    ],
  ])("rejects %s and keeps existing data", async (_name, corrupt) => {
    const { db, backup } = await seededBackup();
    const before = await exportBackup(db, now);
    corrupt(backup);
    await expect(importBackup(db, backup)).rejects.toThrow(BackupError);
    expect(await exportBackup(db, now)).toEqual(before);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("error messages do not echo user content", () => {
    try {
      parseBackup({
        format: "lumiglot-backup",
        version: 1,
        exportedAt: 0,
        tables: { profiles: [{ id: "secret-text" }] },
      });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain("secret-text");
    }
  });
});

describe("schema versions", () => {
  it("are strictly increasing and opening creates the latest one", async () => {
    const versions = SCHEMA_VERSIONS.map((v) => v.version);
    expect(versions).toEqual([...versions].sort((a, b) => a - b));
    expect(new Set(versions).size).toBe(versions.length);
    const db = open();
    opened.push(db);
    await db.open();
    expect(db.verno).toBe(versions.at(-1));
  });
});

describe("statistics in the backup (M9-T3)", () => {
  const row = (watchedSec: number, device = "abcd1234") => ({
    id: `2026-05-01|en|${device}`,
    day: "2026-05-01",
    lang: "en",
    device,
    watchedSec,
    reviews: 0,
    blindPassed: 0,
    blindAsked: 0,
    spoken: 0,
  });

  it("round-trips, and an old backup without stats still imports", async () => {
    const db = open();
    opened.push(db);
    await db.stats.put(row(300));
    const backup = await exportBackup(db, now);
    expect(backup.tables.stats).toEqual([row(300)]);
    const { stats: _omitted, ...old } = backup.tables;
    expect(parseBackup({ ...backup, tables: old }).tables.stats).toEqual([]);
  });

  it("importing the same file twice never doubles a day, and never lowers a newer one", async () => {
    const db = open();
    opened.push(db);
    const file = await exportBackup(db, now);
    await db.stats.put(row(300));
    const withStats = await exportBackup(db, now);
    await importBackup(db, withStats);
    await importBackup(db, withStats);
    expect((await db.stats.toArray()).map((r) => r.watchedSec)).toEqual([300]);
    await db.stats.put(row(900));
    await importBackup(db, file); // older file without stats: today's minutes stay
    expect((await db.stats.toArray()).map((r) => r.watchedSec)).toEqual([900]);
  });

  it("wipe erases the statistics, and clearStats erases only them", async () => {
    const db = open();
    opened.push(db);
    await db.stats.put(row(300));
    await db.history.clear();
    await seed(db);
    await clearStats(db);
    expect(await db.stats.count()).toBe(0);
    expect(await db.lexemes.count()).toBeGreaterThan(0);
    await db.stats.put(row(60));
    await wipe(db);
    expect(await db.stats.count()).toBe(0);
  });

  it("upgrades a version-2 database keeping its data", async () => {
    const idb = new IDBFactory();
    const old = new Dexie("up", { indexedDB: idb, IDBKeyRange });
    for (const { version, stores } of SCHEMA_VERSIONS.filter((v) => v.version <= 2))
      old.version(version).stores(stores);
    await old.table("lexemes").put({ id: "en:the", lang: "en", lemma: "the" });
    old.close();
    const again = openDb({ indexedDB: idb, IDBKeyRange }, "up");
    opened.push(again);
    await again.open();
    expect(await again.stats.count()).toBe(0);
    expect(await again.lexemes.get("en:the")).toMatchObject({ lemma: "the" });
  });

  it("addStats creates then adds to the same row", async () => {
    const db = open();
    opened.push(db);
    const key = { day: "2026-05-01", lang: "en", device: "abcd1234" };
    await addStats(db, key, { watchedSec: 10 });
    await addStats(db, key, { watchedSec: 5, reviews: 1 });
    expect(await listStats(db)).toMatchObject([{ watchedSec: 15, reviews: 1 }]);
  });
});

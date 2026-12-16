import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { type Backup, BackupError, exportBackup, importBackup, parseBackup, wipe } from "./backup";
import { type LumiglotDb, openDb, SCHEMA_VERSIONS } from "./db";
import { JSON_LIMITS } from "./json-value";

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
      fc.asyncProperty(fc.jsonValue(), async (value) => {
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

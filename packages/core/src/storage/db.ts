import Dexie, { type DexieOptions, type EntityTable, type Transaction } from "dexie";
import type { StatsDay } from "../stats/record";
import type { HistoryEntry } from "./history-schema";
import type { Analysis, Card, Lexeme, Profile, SavedItem, StoredTrack } from "./schema";

export const DEFAULT_DB_NAME = "lumiglot";

/**
 * IndexedDB implementation to use: the browser's in apps, fake-indexeddb in tests.
 * Injected so this package never touches DOM globals.
 */
export type StorageBackend = Required<Pick<DexieOptions, "indexedDB" | "IDBKeyRange">>;

/**
 * Schema history. Never edit a released entry: append a new version (with an `upgrade` when
 * existing rows must change) so users' databases migrate forward.
 */
export const SCHEMA_VERSIONS: readonly {
  version: number;
  stores: Record<string, string>;
  upgrade?: (tx: Transaction) => Promise<void>;
}[] = [
  {
    version: 1,
    stores: {
      profiles: "id",
      lexemes: "id, [lang+status], updatedAt",
      saved: "id, lang, createdAt",
      cards: "id, due",
      tracks: "id, lang",
      analyses: "id, trackId",
    },
  },
  // M7d-T2: watch history. Only adds a table; no rows of version 1 change.
  { version: 2, stores: { history: "id, lastOpenedAt" } },
  // M9-T3: local statistics, one row per day, language and device. Only adds a table.
  { version: 3, stores: { stats: "id, day" } },
];

export const TABLE_NAMES = [
  "profiles",
  "lexemes",
  "saved",
  "cards",
  "tracks",
  "analyses",
  "history",
  "stats",
] as const;
export type TableName = (typeof TABLE_NAMES)[number];

export type LumiglotDb = Dexie & {
  profiles: EntityTable<Profile, "id">;
  lexemes: EntityTable<Lexeme, "id">;
  saved: EntityTable<SavedItem, "id">;
  cards: EntityTable<Card, "id">;
  tracks: EntityTable<StoredTrack, "id">;
  analyses: EntityTable<Analysis, "id">;
  history: EntityTable<HistoryEntry, "id">;
  stats: EntityTable<StatsDay, "id">;
};

export function openDb(backend: StorageBackend, name: string = DEFAULT_DB_NAME): LumiglotDb {
  const db = new Dexie(name, backend) as LumiglotDb;
  for (const { version, stores, upgrade } of SCHEMA_VERSIONS) {
    const declared = db.version(version).stores(stores);
    if (upgrade) declared.upgrade(upgrade);
  }
  return db;
}

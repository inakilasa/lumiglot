// The app's single study database (browser IndexedDB).
import { type LumiglotDb, openDb } from "@lumiglot/core";

let db: LumiglotDb | undefined;
export function studyDb(): LumiglotDb {
  db ??= openDb({ indexedDB, IDBKeyRange });
  return db;
}

/** Hex SHA-256 of a string: stable ids for identical subtitle content. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

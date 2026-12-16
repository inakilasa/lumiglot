import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { exportBackup } from "./backup";
import { openDb } from "./db";
import { KeyStoreError, openKeyStore } from "./keys";

const backend = () => ({ indexedDB: new IDBFactory(), IDBKeyRange });

describe("key store", () => {
  it("saves, loads per provider, reports status without values, removes", async () => {
    const store = openKeyStore(backend());
    await store.save("tmdb", "readAccessToken", "  token-1 ");
    await store.save("opensubtitles", "apiKey", "os-key");
    await store.save("opensubtitles", "loginToken", "jwt");
    expect(await store.load("tmdb")).toEqual({ readAccessToken: "token-1" });
    expect(await store.status("opensubtitles")).toEqual(["apiKey", "loginToken"]);
    await store.remove("opensubtitles", "loginToken");
    expect(await store.load("opensubtitles")).toEqual({ apiKey: "os-key" });
    await store.clearAll();
    expect(await store.load("tmdb")).toEqual({});
    store.close();
  });

  it("rejects bad names and values", async () => {
    const store = openKeyStore(backend());
    await expect(store.save("tmdb", "a:b", "x")).rejects.toBeInstanceOf(KeyStoreError);
    await expect(store.save("tmdb", "token", "has space")).rejects.toBeInstanceOf(KeyStoreError);
    await expect(store.save("tmdb", "token", "   ")).rejects.toBeInstanceOf(KeyStoreError);
    await expect(store.load("../x")).rejects.toBeInstanceOf(KeyStoreError);
    store.close();
  });

  it("errors never contain the secret value", async () => {
    const store = openKeyStore(backend());
    const error = await store.save("tmdb", "token", "secret value").catch((e: unknown) => e);
    expect(String(error)).not.toContain("secret");
    store.close();
  });

  it("keeps keys out of backups (separate database)", async () => {
    const shared = backend();
    const keys = openKeyStore(shared);
    await keys.save("tmdb", "readAccessToken", "never-exported");
    const db = openDb(shared);
    const backup = JSON.stringify(await exportBackup(db, () => 0));
    expect(backup).not.toContain("never-exported");
    keys.close();
    db.close();
  });
});

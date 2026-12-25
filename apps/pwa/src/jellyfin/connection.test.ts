import "fake-indexeddb/auto";
import { openKeyStore } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { forgetConnection, loadConnection, saveConnection } from "./connection";

function memoryStore() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const connection = {
  v: 1 as const,
  base: "https://media.example.org",
  userId: "0123456789abcdef0123456789abcdef",
  serverName: "Home",
  deviceId: "0123456789abcdef",
  token: "token-0123456789",
};

describe("Jellyfin connection store", () => {
  it("keeps the token out of localStorage and loads it back", async () => {
    const store = memoryStore();
    const keys = openKeyStore({ indexedDB, IDBKeyRange }, `jf-${Math.random()}`);
    await saveConnection(store, keys, connection);
    expect([...store.map.values()].join()).not.toContain(connection.token);
    expect(await loadConnection(store, keys, false)).toEqual(connection);
    await forgetConnection(store, keys);
    expect(await loadConnection(store, keys, false)).toBeNull();
    expect(await keys.status("jellyfin")).toEqual([]);
  });

  it("drops a tampered or http record and a record without token", async () => {
    const store = memoryStore();
    const keys = openKeyStore({ indexedDB, IDBKeyRange }, `jf-${Math.random()}`);
    await saveConnection(store, keys, connection);
    store.setItem(
      "lumiglot.jellyfin",
      JSON.stringify({ ...connection, token: undefined, base: "http://x.org" }),
    );
    expect(await loadConnection(store, keys, false)).toBeNull();
    expect(store.map.size).toBe(0);
    store.setItem("lumiglot.jellyfin", JSON.stringify({ ...connection, token: undefined }));
    await keys.clearAll();
    expect(await loadConnection(store, keys, false)).toBeNull();
  });
});

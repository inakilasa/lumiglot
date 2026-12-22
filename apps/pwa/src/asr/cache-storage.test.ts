import { describe, expect, it } from "vitest";
import { ASR_CACHE_NAME, cacheStoragePort } from "./cache-storage";

function fakeStorage(): { storage: CacheStorage; names: string[] } {
  const entries = new Map<string, Response>();
  const names: string[] = [];
  const cache = {
    match: async (key: string) => entries.get(key)?.clone(),
    put: async (key: string, response: Response) => void entries.set(key, response),
    delete: async (key: string) => entries.delete(key),
  };
  const storage = {
    open: async (name: string) => {
      names.push(name);
      return cache;
    },
  };
  return { storage: storage as unknown as CacheStorage, names };
}

describe("cacheStoragePort", () => {
  it("round-trips bytes in the ASR cache and forgets deleted ones", async () => {
    const { storage, names } = fakeStorage();
    const port = cacheStoragePort(storage);
    await port.put("https://x.test/f", new Uint8Array([1, 2, 3]));
    expect([...((await port.get("https://x.test/f")) ?? [])]).toEqual([1, 2, 3]);
    expect(await port.has("https://x.test/f")).toBe(true);
    expect(await port.has("https://x.test/other")).toBe(false);
    expect(await port.delete("https://x.test/f")).toBe(true);
    expect(await port.get("https://x.test/f")).toBeUndefined();
    expect(await port.has("https://x.test/f")).toBe(false);
    expect(new Set(names)).toEqual(new Set([ASR_CACHE_NAME]));
  });
});

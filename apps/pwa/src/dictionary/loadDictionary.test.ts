import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCapped, loadDictionary, resetDictionaryCache } from "./loadDictionary";

const FILE = '{"format":1,"entries":{"run":[["v",["correr"],[]]]}}';

describe("loadDictionary", () => {
  beforeEach(resetDictionaryCache);

  it("fetches the asset once and parses it", async () => {
    const fetchText = vi.fn().mockResolvedValue(FILE);
    const first = await loadDictionary("en", fetchText);
    await loadDictionary("en", fetchText);
    expect(first.get("run")?.[0]?.[1]).toEqual(["correr"]);
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it("keeps each language apart", async () => {
    const french = '{"format":1,"entries":{"courir":[["v",["correr"],[]]]}}';
    await loadDictionary("en", () => Promise.resolve(FILE));
    const other = await loadDictionary("fr", () => Promise.resolve(french));
    expect([...other.keys()]).toEqual(["courir"]);
  });

  it("retries after a failure and rejects invalid files", async () => {
    await expect(loadDictionary("en", () => Promise.reject(new Error("offline")))).rejects.toThrow(
      "offline",
    );
    await expect(loadDictionary("en", () => Promise.resolve("{}"))).rejects.toThrow();
    await expect(loadDictionary("en", () => Promise.resolve(FILE))).resolves.toBeDefined();
  });
});

describe("fetchCapped", () => {
  it("rejects HTTP errors and oversized bodies", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    await expect(fetchCapped("/d.json")).rejects.toThrow("HTTP 500");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("x".repeat(7_000_000))));
    await expect(fetchCapped("/d.json")).rejects.toThrow("too large");
    vi.unstubAllGlobals();
  });
});

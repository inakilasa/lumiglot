import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCapped, loadEnEsDictionary, resetDictionaryCache } from "./loadDictionary";

const FILE = '{"format":1,"entries":{"run":[["v",["correr"],[]]]}}';

describe("loadEnEsDictionary", () => {
  beforeEach(resetDictionaryCache);

  it("fetches the asset once and parses it", async () => {
    const fetchText = vi.fn().mockResolvedValue(FILE);
    const first = await loadEnEsDictionary(fetchText);
    await loadEnEsDictionary(fetchText);
    expect(first.get("run")?.[0]?.[1]).toEqual(["correr"]);
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it("retries after a failure and rejects invalid files", async () => {
    await expect(loadEnEsDictionary(() => Promise.reject(new Error("offline")))).rejects.toThrow(
      "offline",
    );
    await expect(loadEnEsDictionary(() => Promise.resolve("{}"))).rejects.toThrow();
    await expect(loadEnEsDictionary(() => Promise.resolve(FILE))).resolves.toBeDefined();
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

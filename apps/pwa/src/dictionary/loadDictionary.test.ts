import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadEnEsDictionary, resetDictionaryCache } from "./loadDictionary";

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

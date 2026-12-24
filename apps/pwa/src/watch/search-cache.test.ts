import type { RankedCandidate } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { createSearchCache } from "./search-cache";

const entry = (id: string): RankedCandidate[] => [
  { candidate: { providerId: "p", id, lang: "en", release: "r", format: "srt" }, score: 0.5 },
];

describe("search cache", () => {
  it("returns what was stored and forgets the oldest beyond its size", () => {
    const cache = createSearchCache(2);
    cache.set("a", entry("a"));
    cache.set("b", entry("b"));
    cache.get("a"); // a is now the freshest
    cache.set("c", entry("c"));
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toEqual(entry("a"));
    expect(cache.get("c")).toEqual(entry("c"));
  });

  it("refuses data that does not validate", () => {
    const cache = createSearchCache();
    const bad = [{ candidate: { id: "" }, score: Number.NaN }] as unknown as RankedCandidate[];
    expect(cache.set("x", bad)).toBe(false);
    expect(cache.get("x")).toBeUndefined();
  });
});

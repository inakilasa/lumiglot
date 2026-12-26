import { describe, expect, it } from "vitest";
import { normalizeEn } from "./normalize";

describe("normalizeEn", () => {
  it("lowercases and strips accents", () => {
    expect(normalizeEn("Café")).toBe("cafe");
    expect(normalizeEn("NAÏVE")).toBe("naive");
  });

  it("folds curly apostrophes to straight ones", () => {
    expect(normalizeEn("don’t")).toBe("don't");
    expect(normalizeEn("it‘s")).toBe("it's");
  });

  it("returns an empty string for empty input", () => {
    expect(normalizeEn("")).toBe("");
  });
});

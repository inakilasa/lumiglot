import { describe, expect, it } from "vitest";
import { FILM_COLOURS, filmColour } from "./film-colour";

describe("the colour of a film", () => {
  it("is the same for a film and its history row (with or without the year)", () => {
    expect(filmColour("The Matrix (1999)")).toBe(filmColour("The Matrix"));
  });

  it("is the same for every episode of a series", () => {
    expect(filmColour("Breaking Bad · S01E01 · Pilot")).toBe(filmColour("Breaking Bad"));
  });

  it("always names a palette, also without a title", () => {
    for (const title of [undefined, "", "Amélie", "七人の侍"])
      expect(FILM_COLOURS).toContain(filmColour(title));
  });

  it("uses every palette over a few titles", () => {
    const titles = Array.from({ length: 60 }, (_, i) => `Film number ${i}`);
    expect(new Set(titles.map(filmColour)).size).toBe(FILM_COLOURS.length);
  });
});

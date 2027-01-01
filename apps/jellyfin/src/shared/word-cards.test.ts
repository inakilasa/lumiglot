import { describe, expect, it } from "vitest";
import { cardsNow, MAX_CARDS, STAY_MS, wordCards } from "./word-cards";

const line = (startMs: number, ...keys: string[]) => ({
  startMs,
  endMs: startMs + 2_000,
  words: keys.map((key) => ({ key, surface: key, gloss: `${key}!` })),
});
const keysAt = (cards: ReturnType<typeof wordCards>, ms: number) =>
  cardsNow(cards, ms).map((card) => card.key);

describe("wordCards", () => {
  it("keeps a word for ten seconds, also when its line has gone", () => {
    const cards = wordCards([line(1_000, "dusty"), line(4_000)]);
    expect(keysAt(cards, 999)).toEqual([]);
    expect(keysAt(cards, 1_000)).toEqual(["dusty"]);
    expect(keysAt(cards, 1_000 + STAY_MS - 1)).toEqual(["dusty"]);
    expect(keysAt(cards, 1_000 + STAY_MS)).toEqual([]);
  });

  it("shows two words, each for its own ten seconds", () => {
    const cards = wordCards([line(0, "dusty"), line(3_000, "lantern")]);
    expect(keysAt(cards, 9_999)).toEqual(["dusty", "lantern"]);
    expect(keysAt(cards, 10_000)).toEqual(["lantern"]);
    expect(keysAt(cards, 13_000)).toEqual([]);
  });

  it("takes the oldest away when a third comes before its time", () => {
    const cards = wordCards([line(0, "dusty"), line(3_000, "lantern"), line(6_000, "strait")]);
    expect(keysAt(cards, 5_999)).toEqual(["dusty", "lantern"]);
    expect(keysAt(cards, 6_000)).toEqual(["lantern", "strait"]);
  });

  it("starts the ten seconds again when the word is said again", () => {
    const cards = wordCards([line(0, "dusty"), line(5_000, "dusty", "lantern")]);
    expect(cards).toHaveLength(2);
    expect(keysAt(cards, 14_999)).toEqual(["dusty", "lantern"]);
  });

  it("counts a word said again as the newest", () => {
    const cards = wordCards([
      line(0, "dusty"),
      line(3_000, "lantern"),
      line(5_000, "dusty"),
      line(6_000, "strait"),
    ]);
    expect(keysAt(cards, 6_000)).toEqual(["dusty", "strait"]);
  });

  it("leaves with a line that changes just before its time", () => {
    const cards = wordCards([line(0, "dusty"), line(9_400)]);
    expect(cards[0]?.endMs).toBe(9_400);
  });

  it("never shows more than two, nor two in one place", () => {
    const lines = Array.from({ length: 12 }, (_, i) =>
      line(i * 700, `a${i}`, `b${i % 4}`, `c${i}`),
    );
    const cards = wordCards(lines);
    for (let ms = 0; ms < 20_000; ms += 100) {
      const places = cardsNow(cards, ms).map((card) => card.place);
      expect(new Set(places).size).toBe(places.length);
      expect(places.length).toBeLessThanOrEqual(MAX_CARDS);
    }
  });

  it("leaves out the words the person knows", () => {
    expect(wordCards([line(0, "dusty", "lantern")], new Set(["dusty"]))).toMatchObject([
      { key: "lantern", place: 0 },
    ]);
  });
});

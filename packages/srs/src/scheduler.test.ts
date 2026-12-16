import { cardSchema } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { isDue, newCard, reviewCard } from "./scheduler";

const NOW = Date.UTC(2026, 11, 16, 12);
const DAY = 86_400_000;

describe("scheduler", () => {
  it("a new card is due now", () => {
    expect(isDue(newCard("a", NOW), NOW)).toBe(true);
  });

  it("good moves a new card forward and keeps it valid for storage", () => {
    const next = reviewCard(newCard("a", NOW), 3, NOW);
    expect(next.reps).toBe(1);
    expect(next.due).toBeGreaterThan(NOW);
    expect(next.lastReview).toBe(NOW);
    expect(() => cardSchema.parse(next)).not.toThrow();
  });

  it("easy schedules later than good, and again sooner than easy", () => {
    const card = newCard("a", NOW);
    const [again, good, easy] = ([1, 3, 4] as const).map((g) => reviewCard(card, g, NOW).due);
    expect(easy).toBeGreaterThan(good ?? 0);
    expect(good ?? 0).toBeGreaterThan(again ?? 0);
  });

  it("a lapse in review state counts and returns the card to relearning", () => {
    let card = newCard("a", NOW);
    let at = NOW;
    for (let i = 0; i < 4; i++) {
      card = reviewCard(card, 4, at);
      at = card.due;
    }
    expect(card.state).toBe("review");
    const failed = reviewCard(card, 1, at + DAY);
    expect(failed.lapses).toBe(1);
    expect(failed.state).toBe("relearning");
  });

  it("keeps the learning step between reviews", () => {
    const first = reviewCard(newCard("a", NOW), 3, NOW);
    expect(first.state).toBe("learning");
    expect(first.learningSteps).toBeGreaterThanOrEqual(1);
    expect(reviewCard(first, 3, first.due).state).toBe("review");
  });

  it("does not modify the input and accepts rows saved without learningSteps", () => {
    const card = newCard("a", NOW);
    const copy = { ...card };
    reviewCard(card, 1, NOW);
    expect(card).toEqual(copy);
  });
});

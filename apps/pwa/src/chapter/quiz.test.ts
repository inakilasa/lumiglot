import type { SavedItem } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { buildQuiz, fillerWords, QUIZ_SIZE } from "./quiz";

const item = (text: string, sentence = `Look, the ${text} is here.`): SavedItem => ({
  id: `en:${text}:${sentence}`,
  lang: "en",
  kind: "word",
  text,
  sentence,
  createdAt: 1,
});
/** Repeatable chance. */
const seeded = () => {
  let seed = 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
};

describe("buildQuiz", () => {
  it("hides the word and offers four different options with the right one among them", () => {
    const items = ["storm", "harbour", "ticket", "coat", "door"].map((w) => item(w));
    const quiz = buildQuiz(items, [], seeded());
    expect(quiz).toHaveLength(5);
    for (const question of quiz) {
      expect(question.line).toBe("Look, the _____ is here.");
      expect(new Set(question.options).size).toBe(4);
      expect(question.options).toContain(question.item.text);
    }
  });
  it("fills in with words of the film, never one already in the line", () => {
    const [question] = buildQuiz([item("storm")], ["here", "train", "Storm", "book"], seeded());
    expect([...(question?.options ?? [])].sort()).toEqual(["book", "storm", "train"]);
  });
  it("leaves out items with nothing to hide, repeats, and those without a wrong option", () => {
    expect(buildQuiz([item("storm", "No such word.")], ["train"], seeded())).toEqual([]);
    expect(buildQuiz([item("storm")], [], seeded())).toEqual([]);
    const twice = [item("storm"), item("storm", "A storm again.")];
    expect(buildQuiz(twice, ["train"], seeded())).toHaveLength(1);
  });
  it("is short", () => {
    const many = Array.from({ length: 30 }, (_, i) => item(`word${String.fromCharCode(97 + i)}`));
    expect(buildQuiz(many, [], seeded())).toHaveLength(QUIZ_SIZE);
  });
});

describe("fillerWords", () => {
  it("takes the longer lower-case words once", () => {
    const cue = { id: "1", startMs: 0, endMs: 1, text: "Neo, the train! The train is late." };
    expect(fillerWords([cue], "en")).toEqual(["train", "late"]);
  });
});

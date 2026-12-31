import { BACKUP_FORMAT, BACKUP_VERSION, parseWordsFile } from "@lumiglot/core";
import { expect, it } from "vitest";
import { wordsFile } from "./export-words";

it("is a words file the app accepts", () => {
  const word = {
    id: "en:abc",
    lang: "en",
    text: "turn off",
    meaning: "apagar",
    sentence: "Turn it off!",
    title: "Film",
    timestampMs: 1_000,
    createdAt: 5,
  };
  const file = JSON.parse(wordsFile([word], 9));
  expect([file.format, file.version]).toEqual([BACKUP_FORMAT, BACKUP_VERSION]);
  expect(parseWordsFile(file).items).toEqual([
    {
      id: "en:abc",
      lang: "en",
      kind: "phrase",
      text: "turn off",
      sentence: "Turn it off!",
      titleRef: { title: "Film" },
      timestampMs: 1_000,
      note: "apagar",
      createdAt: 5,
    },
  ]);
});

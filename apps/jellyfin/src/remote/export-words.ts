// The words file the app reads in "My words" (a backup that only holds saved words).
// Written out by hand: importing the constants would bring the app's whole database code along.
import type { SavedItem } from "@lumiglot/core";
import type { SavedWord } from "../shared/schemas";

function toItem(word: SavedWord): SavedItem {
  return {
    id: word.id,
    lang: word.lang,
    kind: word.text.includes(" ") ? "phrase" : "word",
    text: word.text,
    sentence: word.sentence,
    ...(word.title ? { titleRef: { title: word.title } } : {}),
    timestampMs: word.timestampMs,
    ...(word.meaning ? { note: word.meaning } : {}),
    createdAt: word.createdAt,
  };
}

export function wordsFile(words: readonly SavedWord[], now: number): string {
  const none: never[] = [];
  return JSON.stringify({
    format: "lumiglot-backup",
    version: 1,
    exportedAt: now,
    tables: {
      profiles: none,
      lexemes: none,
      saved: words.map(toItem),
      cards: none,
      tracks: none,
      analyses: none,
      history: none,
      stats: none,
    },
  });
}

export function downloadWords(words: readonly SavedWord[]): void {
  const file = new Blob([wordsFile(words, Date.now())], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "lumiglot-palabras.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

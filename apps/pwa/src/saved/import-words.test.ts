import { MAX_BACKUP_BYTES } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { ImportProblemError, readWordsFile } from "./import-words";

const fake = (text: string, size = text.length) => ({ size, text: async () => text });

describe("readWordsFile", () => {
  it("refuses a big file before reading it", async () => {
    let read = false;
    const big = {
      size: MAX_BACKUP_BYTES + 1,
      text: async () => {
        read = true;
        return "";
      },
    };
    await expect(readWordsFile(big)).rejects.toMatchObject({ problem: "tooBig" });
    expect(read).toBe(false);
  });

  it("says not-a-file for non-JSON and for other JSON", async () => {
    for (const text of ["<html>", "{}", "[1]"])
      await expect(readWordsFile(fake(text))).rejects.toBeInstanceOf(ImportProblemError);
  });

  it("reads the words of a valid file", async () => {
    const text = JSON.stringify({
      format: "lumiglot-backup",
      version: 1,
      tables: { saved: [] },
    });
    expect((await readWordsFile(fake(text))).items).toEqual([]);
  });
});

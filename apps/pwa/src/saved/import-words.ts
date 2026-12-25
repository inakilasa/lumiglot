// Reads a words file the learner picked (untrusted) and adds its words without replacing anything.
import {
  type LumiglotDb,
  MAX_BACKUP_BYTES,
  type MergePlan,
  mergeSaved,
  type ParsedWords,
  parseWordsFile,
  previewMerge,
  TooManyWordsError,
  WordsFileError,
} from "@lumiglot/core";

export type ImportProblem = "notFile" | "tooBig" | "tooMany" | "read";

export class ImportProblemError extends Error {
  constructor(readonly problem: ImportProblem) {
    super(problem);
    this.name = "ImportProblemError";
  }
}

/** Size is checked before the file is read; the text is only ever parsed as JSON data. */
export async function readWordsFile(file: Pick<File, "size" | "text">): Promise<ParsedWords> {
  if (file.size > MAX_BACKUP_BYTES) throw new ImportProblemError("tooBig");
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new ImportProblemError("notFile");
  }
  try {
    return parseWordsFile(json);
  } catch (error) {
    throw new ImportProblemError(error instanceof WordsFileError ? "notFile" : "read");
  }
}

export function preview(db: LumiglotDb, words: ParsedWords): Promise<MergePlan> {
  return previewMerge(db, words.items).catch(() => {
    throw new ImportProblemError("read");
  });
}

export function commit(db: LumiglotDb, words: ParsedWords): Promise<MergePlan> {
  return mergeSaved(db, words.items).catch((error: unknown) => {
    throw new ImportProblemError(error instanceof TooManyWordsError ? "tooMany" : "read");
  });
}

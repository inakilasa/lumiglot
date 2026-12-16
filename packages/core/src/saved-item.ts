// A word or phrase the learner saved while watching, with the line it came from.
import { type SavedItem, savedItemSchema } from "./storage";

export interface SaveRequest {
  lang: string;
  kind: SavedItem["kind"];
  text: string;
  /** The subtitle line it appeared in. */
  sentence: string;
  title?: string | undefined;
  timestampMs?: number | undefined;
}

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * What makes two saves "the same" (hash it for the id): saving a word again from the same line of
 * the same title updates it instead of duplicating; another line or title is a separate example.
 */
export function savedItemFingerprint(request: SaveRequest): string {
  return [
    request.lang,
    request.kind,
    collapse(request.text).toLowerCase(),
    collapse(request.sentence),
    collapse(request.title ?? ""),
  ].join("\n");
}

/** Builds and validates the record; throws on invalid input (e.g. empty text, overlong line). */
export function newSavedItem(request: SaveRequest, id: string, now: number): SavedItem {
  if (collapse(request.text) === "") throw new Error("Nothing to save: empty text");
  const title = request.title === undefined ? undefined : collapse(request.title);
  return savedItemSchema.parse({
    id,
    lang: request.lang,
    kind: request.kind,
    text: collapse(request.text),
    sentence: collapse(request.sentence),
    ...(title ? { titleRef: { title } } : {}),
    ...(request.timestampMs === undefined ? {} : { timestampMs: request.timestampMs }),
    createdAt: now,
  });
}

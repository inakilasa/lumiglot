// Splits a subtitle line into tappable words and the text between them (spaces, punctuation).
import { segmentFrench } from "./fr/segment";

export interface Segment {
  text: string;
  /** True for words a learner can tap (letters/numbers), false for spaces and punctuation. */
  isWord: boolean;
  /** Offset in the original line (UTF-16 units). */
  index: number;
}

const segmenters = new Map<string, Intl.Segmenter>();

/** Unknown or invalid tags fall back to the default locale instead of throwing. */
function supportedLocale(lang: string): string | undefined {
  try {
    return Intl.Segmenter.supportedLocalesOf([lang])[0];
  } catch {
    return undefined;
  }
}

/** Cached per resolved locale, so arbitrary tags from providers cannot grow the cache. */
function segmenterFor(lang: string): Intl.Segmenter {
  const locale = supportedLocale(lang);
  const key = locale ?? "";
  let segmenter = segmenters.get(key);
  if (!segmenter) {
    segmenter = new Intl.Segmenter(locale, { granularity: "word" });
    segmenters.set(key, segmenter);
  }
  return segmenter;
}

/** Joining every segment's text gives back the line exactly. */
export function segmentLine(text: string, lang: string): Segment[] {
  const parts = Array.from(segmenterFor(lang).segment(text), (part) => ({
    text: part.segment,
    isWord: part.isWordLike === true,
    index: part.index,
  }));
  return /^fr(?:-|$)/i.test(lang) ? segmentFrench(parts) : parts;
}

/** A word or run of words picked in one line. */
export interface Selection {
  text: string;
  kind: "word" | "phrase";
}

/**
 * Text from the word at offset `from` to the end of the word at `to` (either order), with the
 * spacing in between collapsed; empty text when no word starts in that range.
 */
export function selectionText(line: string, lang: string, from: number, to: number): Selection {
  const start = Math.min(from, to);
  const last = Math.max(from, to);
  const words = segmentLine(line, lang).filter(
    (s) => s.isWord && s.index >= start && s.index <= last,
  );
  const first = words[0];
  const end = words.at(-1);
  if (!first || !end) return { text: "", kind: "word" };
  const text = line.slice(first.index, end.index + end.text.length).replace(/\s+/g, " ");
  return { text, kind: words.length > 1 ? "phrase" : "word" };
}

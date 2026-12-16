// Splits a subtitle line into tappable words and the text between them (spaces, punctuation).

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
  return Array.from(segmenterFor(lang).segment(text), (part) => ({
    text: part.segment,
    isWord: part.isWordLike === true,
    index: part.index,
  }));
}

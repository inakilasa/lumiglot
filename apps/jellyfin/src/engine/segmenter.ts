// Word segmentation for the plugin's JavaScript engine (Jint), which has no Intl.Segmenter.
// Subtitles only need words with inner apostrophes and numbers (French and Italian are split further by
// @lumiglot/nlp); the rest is separators.
const WORD =
  /[\p{L}\p{M}\p{N}_]+(?:['’.:·][\p{L}\p{M}]+|[.,'’][\p{N}]+)*|\s|[^\p{L}\p{M}\p{N}_\s]/gu;
const WORD_LIKE = /[\p{L}\p{N}]/u;

export interface WordPart {
  segment: string;
  index: number;
  isWordLike: boolean;
}

export function splitWords(text: string): WordPart[] {
  return Array.from(text.matchAll(WORD), (match) => ({
    segment: match[0],
    index: match.index,
    isWordLike: WORD_LIKE.test(match[0]),
  }));
}

class RegexSegmenter {
  static supportedLocalesOf(locales: string[]): string[] {
    return locales;
  }
  segment(text: string): WordPart[] {
    return splitWords(text);
  }
}

/** Gives the engine the one part of Intl that @lumiglot/nlp uses. Does nothing where it exists. */
export function installSegmenter(scope: { Intl?: object } = globalThis): void {
  scope.Intl ??= {};
  if (!("Segmenter" in scope.Intl)) {
    Object.defineProperty(scope.Intl, "Segmenter", { value: RegexSegmenter });
  }
}

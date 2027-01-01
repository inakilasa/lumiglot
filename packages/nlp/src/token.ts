// A word in a subtitle line, as language packs see it.

export interface Token {
  /** As written in the line ("Don't"). */
  text: string;
  /** Lowercase, apostrophes normalised ("don't"); the key for lemmas and lookups. */
  normal: string;
  /** Offset in the original line (UTF-16 units). */
  index: number;
  /** Set when punctuation separates this word from the previous one ("Wait. Look"). */
  afterPunctuation?: true;
}

/** A word of a line, or the text between two. */
export interface Segment {
  text: string;
  /** True for words a learner can tap (letters/numbers), false for spaces and punctuation. */
  isWord: boolean;
  /** Offset in the original line (UTF-16 units). */
  index: number;
}

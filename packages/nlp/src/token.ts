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

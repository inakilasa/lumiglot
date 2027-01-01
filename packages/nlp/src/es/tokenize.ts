// Spanish tokenizer: the words of a line, with normalised forms.
import { segmentLine } from "../segment";
import type { Token } from "../token";
import { normalizeEs } from "./normalize";

const HAS_LETTER = /\p{L}/u;
const BLANK = /^\s*$/u;

/** Words with at least one letter; a word after punctuation is marked, as in English. */
export function tokenizeEs(text: string): Token[] {
  const tokens: Token[] = [];
  let punctuation = false;
  for (const s of segmentLine(text, "es")) {
    if (s.isWord && HAS_LETTER.test(s.text)) {
      const token: Token = { text: s.text, normal: normalizeEs(s.text), index: s.index };
      tokens.push(punctuation && tokens.length > 0 ? { ...token, afterPunctuation: true } : token);
      punctuation = false;
    } else if (!BLANK.test(s.text)) {
      punctuation = true;
    }
  }
  return tokens;
}

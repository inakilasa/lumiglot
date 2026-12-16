// English tokenizer: the words of a line (Intl.Segmenter), with normalised forms.
import { segmentLine } from "../segment";
import type { Token } from "../token";
import { normalizeEn } from "./normalize";

const HAS_LETTER = /\p{L}/u;
const BLANK = /^\s*$/u;

/**
 * Words with at least one letter; numbers, spaces and punctuation are dropped. A word after
 * punctuation is marked, so expressions are not matched across "Wait. Look up".
 */
export function tokenizeEn(text: string): Token[] {
  const tokens: Token[] = [];
  let punctuation = false;
  for (const s of segmentLine(text, "en")) {
    if (s.isWord && HAS_LETTER.test(s.text)) {
      const token: Token = { text: s.text, normal: normalizeEn(s.text), index: s.index };
      tokens.push(punctuation && tokens.length > 0 ? { ...token, afterPunctuation: true } : token);
      punctuation = false;
    } else if (!BLANK.test(s.text)) {
      punctuation = true;
    }
  }
  return tokens;
}

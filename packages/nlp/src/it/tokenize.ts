// Italian tokenizer: the words of a line, with normalised forms.
import { segmentLine } from "../segment";
import type { Token } from "../token";
import { normalizeIt } from "./normalize";

const HAS_LETTER = /\p{L}/u;
const BLANK = /^\s*$/u;
/** "E' vero", "E’ tardi": an accent typed as an apostrophe; before a noun it is never cut. */
const IS = /^e['’]$/i;

/** Words with at least one letter; a word after punctuation is marked, as in English. */
export function tokenizeIt(text: string): Token[] {
  const tokens: Token[] = [];
  let punctuation = false;
  for (const s of segmentLine(text, "it")) {
    if (s.isWord && HAS_LETTER.test(s.text)) {
      const normal = IS.test(s.text) ? "è" : normalizeIt(s.text);
      const token: Token = { text: s.text, normal, index: s.index };
      tokens.push(punctuation && tokens.length > 0 ? { ...token, afterPunctuation: true } : token);
      punctuation = false;
    } else if (!BLANK.test(s.text)) {
      punctuation = true;
    }
  }
  return tokens;
}

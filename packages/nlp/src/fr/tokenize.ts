// French tokenizer: the words of a line, with normalised forms.
import { segmentLine } from "../segment";
import type { Token } from "../token";
import { normalizeFr } from "./normalize";

const HAS_LETTER = /\p{L}/u;
const BLANK = /^\s*$/u;
/** Separators inside a run ("allez-y", "a-t-il"): not punctuation, as no space surrounds them. */
const JOINT = /^[-‐‑t]$/i;
const IL = /^ils?$/;

/** "s'il" is "si il"; any other "s'" is the reflexive "se". */
function readS(tokens: Token[]): Token[] {
  return tokens.map((token, i) => {
    const next = tokens[i + 1]?.normal ?? "";
    return token.normal === "s'" && IL.test(next) ? { ...token, normal: "si" } : token;
  });
}

/** Words with at least one letter; a word after punctuation is marked, as in English. */
export function tokenizeFr(text: string): Token[] {
  const tokens: Token[] = [];
  let punctuation = false;
  let joined = false;
  for (const s of segmentLine(text, "fr")) {
    if (s.isWord && HAS_LETTER.test(s.text)) {
      const token: Token = { text: s.text, normal: normalizeFr(s.text), index: s.index };
      tokens.push(punctuation && tokens.length > 0 ? { ...token, afterPunctuation: true } : token);
      punctuation = false;
      joined = true;
    } else {
      const isJoint: boolean = joined && JOINT.test(s.text);
      if (!isJoint && !BLANK.test(s.text)) punctuation = true;
      joined = isJoint;
    }
  }
  return readS(tokens);
}

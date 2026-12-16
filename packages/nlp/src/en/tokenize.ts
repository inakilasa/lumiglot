// English tokenizer: the words of a line (Intl.Segmenter), with normalised forms.
import { segmentLine } from "../segment";
import type { Token } from "../token";
import { normalizeEn } from "./normalize";

const HAS_LETTER = /\p{L}/u;

/** Words with at least one letter; numbers, spaces and punctuation are dropped. */
export function tokenizeEn(text: string): Token[] {
  return segmentLine(text, "en")
    .filter((s) => s.isWord && HAS_LETTER.test(s.text))
    .map((s) => ({ text: s.text, normal: normalizeEn(s.text), index: s.index }));
}

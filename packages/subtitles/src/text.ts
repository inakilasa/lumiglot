import { SUBTITLE_LIMITS } from "./limits";

// Bounded character classes keep every pattern linear-time on hostile input.
const HTML_LIKE_TAG = /<[^<>\n]{0,200}>/g; // <i>, </b>, <font color="x">, <c.yellow>, <v Bob>, <00:01.000>
const ASS_OVERRIDE = /\{\\[^{}\n]{0,200}\}/g; // {\an8}, {\i1}
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
  "&lrm;": "",
  "&rlm;": "",
};
const ENTITY = /&(?:amp|lt|gt|quot|#39|nbsp|lrm|rlm);/g;

/** Plain text of a cue: styling removed, entities decoded, lines trimmed, blank lines dropped. */
export function cleanCueText(lines: readonly string[]): string {
  const text = lines
    .map((line) =>
      line
        .replace(HTML_LIKE_TAG, "")
        .replace(ASS_OVERRIDE, "")
        .replace(ENTITY, (entity) => ENTITIES[entity] ?? entity)
        .replace(/[ \t]+/g, " ")
        .trim(),
    )
    .filter((line) => line !== "")
    .join("\n");
  return text.slice(0, SUBTITLE_LIMITS.maxCueTextChars);
}

/** Strip BOM and normalise CRLF / lone CR line endings to LF. */
export function normaliseNewlines(input: string): string {
  return input.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
}

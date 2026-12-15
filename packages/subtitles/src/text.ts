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
  return truncate(text, SUBTITLE_LIMITS.maxCueTextChars);
}

/** Cut to `max` UTF-16 units without leaving half of a surrogate pair at the end. */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/** Strip BOM and normalise CRLF / lone CR line endings to LF. */
export function normaliseNewlines(input: string): string {
  return input.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
}

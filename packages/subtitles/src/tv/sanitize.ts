// Text going into a file a TV will show. Subtitle text is untrusted: nothing in it may become
// markup, a timing line, a blank line (ends a cue) or a control character.

/** Longest text kept for a line of a cue; the parser caps a cue at 1,000 characters. */
const MAX_LINE_CHARS = 300;

/**
 * Controls (C0 but tab, DEL, C1), line/paragraph separators, bidi overrides/isolates, BOM and
 * zero-width and invisible format characters, Unicode tags: they can hide text, reorder it or end a line where the file does not expect it.
 */
export function isUnsafeChar(code: number): boolean {
  return (
    (code < 0x20 && code !== 0x09 && code !== 0x0a) ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x00ad ||
    code === 0x061c ||
    (code >= 0x200b && code <= 0x200f) ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2060 && code <= 0x206f) ||
    code === 0xfeff ||
    (code >= 0xfff9 && code <= 0xfffb) ||
    (code >= 0xe0000 && code <= 0xe007f)
  );
}

const withoutUnsafe = (text: string) =>
  Array.from(text, (ch) => (isUnsafeChar(ch.codePointAt(0) ?? 0) ? "" : ch)).join("");

// Bounded classes keep these linear-time on hostile input; leftovers are removed character by character below.
const TAG = /<[^<>\n]{0,200}>/g;
const ASS_OVERRIDE = /\{\\[^{}\n]{0,200}\}/g;
// Entities our own parser decodes: an "&" starting one would not survive a round trip.
const ENTITY_START = /&(?=(?:amp|lt|gt|quot|#39|nbsp|lrm|rlm);)/g;

/** One line of plain text: no markup characters, no "-->", single spaces, bounded length. */
export function sanitizeLine(raw: string): string {
  const text = withoutUnsafe(raw)

    .replace(TAG, "")
    .replace(ASS_OVERRIDE, "")
    .replaceAll("-->", "→")
    .replace(/[<>]/g, "") // removing every angle bracket leaves no tag to rebuild
    .replace(/[{}]/g, "") // {\an8}-style overrides some players read in SRT
    .replace(ENTITY_START, "\uff06")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(text);
  return chars.length > MAX_LINE_CHARS
    ? `${chars
        .slice(0, MAX_LINE_CHARS - 1)
        .join("")
        .trimEnd()}…`
    : text;
}

/** Lines of cue text (split at newlines), each sanitised, empty ones dropped. */
export function sanitizeText(raw: string): string[] {
  return raw
    .split(/[\r\n]+/)
    .map(sanitizeLine)
    .filter((line) => line !== "");
}

const MUSIC = /[♪♫♬]/;
const BRACKETED = /\[[^\]\n]{0,200}\]|\([^)\n]{0,200}\)/g;
const SPEAKER_LABEL = /^[A-Z][A-Z .'-]{0,24}:\s+/;

/** True when the line has no speech: only music notes or sound descriptions like "[door slams]". */
export function isNonSpeech(line: string): boolean {
  if (MUSIC.test(line)) return true;
  return line.replace(BRACKETED, "").replace(/[-–—\s.!?…]/g, "") === "";
}

/** The spoken part of a line for word lookup: no sound marks, no "JOHN:" label, no leading dash. */
export function spokenText(line: string): string {
  return line
    .replace(BRACKETED, " ")
    .replace(/^[-–—]\s*/, "")
    .replace(SPEAKER_LABEL, "")
    .replace(/\s+/g, " ")
    .trim();
}

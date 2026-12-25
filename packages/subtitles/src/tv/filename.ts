import { isUnsafeChar } from "./sanitize";

const RESERVED_CHARS = /[<>:"/\\|?*]/g;
const RESERVED_NAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export const MAX_TITLE_CHARS = 80;
/** File systems allow about 255 bytes; the rest of the name (".en.srt") needs a few. */
const MAX_TITLE_BYTES = 200;

function withoutControls(text: string): string {
  return Array.from(text, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || isUnsafeChar(code) ? " " : ch;
  }).join("");
}

function cutChars(text: string, max: number): string {
  const encoder = new TextEncoder();
  let bytes = 0;
  const kept: string[] = [];
  for (const ch of text) {
    bytes += encoder.encode(ch).length;
    if (kept.length >= max || bytes > MAX_TITLE_BYTES) break;
    kept.push(ch);
  }
  return kept.join("");
}

/** Without dots or spaces at either end (hidden files; Windows drops trailing ones). */
function trimDots(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && ". ".includes(text.charAt(start))) start++;
  while (end > start && ". ".includes(text.charAt(end - 1))) end--;
  return text.slice(start, end);
}

/** A file name base that is safe on any system: no separators, no reserved characters or names. */
export function safeTitle(title: string): string {
  const plain = withoutControls(title).replace(RESERVED_CHARS, " ").replace(/\s+/g, " ");
  const cleaned = trimDots(cutChars(plain, MAX_TITLE_CHARS));
  if (cleaned === "") return "subtitles";
  // Windows treats "CON.anything" as the device too.
  return RESERVED_NAMES.test(cleaned.split(".", 1)[0] ?? "") ? `${cleaned}_` : cleaned;
}

/** "en-US" → "en"; anything that is not a short letter code becomes "und". */
export function languageSuffix(lang: string): string {
  const base = lang.split(/[-_]/, 1)[0]?.toLowerCase() ?? "";
  return /^[a-z]{2,3}$/.test(base) ? base : "und";
}

/** `<title>.<lang>.srt`, the shape Jellyfin and Kodi read (ADR-0016); the user matches it to the film. */
export function suggestFileName(title: string | undefined, lang: string): string {
  return `${safeTitle(title ?? "")}.${languageSuffix(lang)}.srt`;
}

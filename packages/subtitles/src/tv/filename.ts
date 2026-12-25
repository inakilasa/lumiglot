const RESERVED_CHARS = /[<>:"/\\|?*]/g;
const RESERVED_NAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export const MAX_TITLE_CHARS = 80;

function withoutControls(text: string): string {
  return Array.from(text, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || (code >= 0x7f && code <= 0x9f) ? " " : ch;
  }).join("");
}

function cutChars(text: string, max: number): string {
  return [...text].slice(0, max).join("");
}

/** A file name base that is safe on any system: no separators, no reserved characters or names. */
export function safeTitle(title: string): string {
  const cleaned = cutChars(
    withoutControls(title).replace(RESERVED_CHARS, " ").replace(/\s+/g, " "),
    MAX_TITLE_CHARS,
  )
    .replace(/^[.\s]+/, "")
    .replace(/[.\s]+$/, "");
  if (cleaned === "") return "subtitles";
  return RESERVED_NAMES.test(cleaned) ? `${cleaned}_` : cleaned;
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

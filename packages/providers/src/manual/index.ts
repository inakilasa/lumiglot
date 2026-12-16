// Manual upload: the user picks an .srt/.vtt file from their device. No network, no keys, no terms.
import { type ParsedSubtitles, parseSubtitles, SUBTITLE_LIMITS } from "@lumiglot/subtitles";
import { decodeSubtitleBytes, type TextEncodingName } from "./decode";

/** What a browser `File` gives us (kept minimal so tests and Node can provide it). */
export interface UploadLike {
  name: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface ManualTrack extends ParsedSubtitles {
  providerId: "manual";
  fileName: string;
  /** Guessed from names like `Movie.en.srt` / `Movie.spa.vtt`; the user can change it. */
  lang?: string;
  encoding: TextEncodingName;
}

export type UploadErrorCode = "unsupported-type" | "too-large";

export class UploadError extends Error {
  constructor(readonly code: UploadErrorCode) {
    super(
      code === "too-large"
        ? "Subtitle file is too large"
        : "Only .srt and .vtt files are supported",
    );
    this.name = "UploadError";
  }
}

/** Same 2 MiB budget as the parser (UTF-16 subtitles still fit: ~1M chars). */
export const MAX_UPLOAD_BYTES = SUBTITLE_LIMITS.maxChars;
const EXTENSION = /\.(srt|vtt)$/i;
// Only real language tags: `.hi.srt` usually means hearing-impaired, `.cc` closed captions.
const KNOWN_LANGS: Record<string, string> = {
  en: "en",
  eng: "en",
  es: "es",
  spa: "es",
  fr: "fr",
  fre: "fr",
  fra: "fr",
  de: "de",
  ger: "de",
  deu: "de",
  it: "it",
  ita: "it",
  pt: "pt",
  por: "pt",
  nl: "nl",
  nld: "nl",
  dut: "nl",
  ca: "ca",
  cat: "ca",
  eu: "eu",
  eus: "eu",
  baq: "eu",
  gl: "gl",
  glg: "gl",
  ja: "ja",
  jpn: "ja",
  ko: "ko",
  kor: "ko",
  zh: "zh",
  zho: "zh",
  chi: "zh",
  ru: "ru",
  rus: "ru",
  pl: "pl",
  pol: "pl",
};

export function guessLanguage(fileName: string): string | undefined {
  const tag = /\.([a-z]{2,3})(?:[._-](?:sdh|hi|forced|cc))?\.(?:srt|vtt)$/i.exec(fileName)?.[1];
  if (tag === undefined) return undefined;
  return KNOWN_LANGS[tag.toLowerCase()];
}

/** Reads and parses an uploaded file; throws UploadError or SubtitleParseError (no file content in messages). */
export async function readSubtitleUpload(file: UploadLike): Promise<ManualTrack> {
  if (!EXTENSION.test(file.name)) throw new UploadError("unsupported-type");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("too-large");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new UploadError("too-large");
  const { text, encoding } = decodeSubtitleBytes(bytes);
  const parsed = parseSubtitles(text);
  const lang = guessLanguage(file.name);
  return {
    providerId: "manual",
    fileName: Array.from(file.name).slice(0, 255).join(""),
    encoding,
    ...parsed,
    ...(lang === undefined ? {} : { lang }),
  };
}

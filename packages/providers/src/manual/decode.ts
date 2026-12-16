// Subtitle files come in many encodings; Spanish/European ones are often Windows-1252.

export type TextEncodingName = "utf-8" | "utf-16le" | "utf-16be" | "windows-1252";

/** BOM first, then strict UTF-8, then Windows-1252 (which decodes any byte sequence). */
export function decodeSubtitleBytes(bytes: Uint8Array): {
  text: string;
  encoding: TextEncodingName;
} {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes), encoding: "utf-16le" };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes), encoding: "utf-16be" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
  }
}

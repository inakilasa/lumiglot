import { describe, expect, it } from "vitest";
import { decodeSubtitleBytes } from "./decode";
import {
  guessLanguage,
  MAX_UPLOAD_BYTES,
  readSubtitleUpload,
  UploadError,
  type UploadLike,
} from "./index";

const SRT = "1\r\n00:00:01,000 --> 00:00:02,500\r\n¿Qué tal, señor?\r\n";

function upload(name: string, bytes: Uint8Array, size = bytes.byteLength): UploadLike {
  return { name, size, arrayBuffer: async () => bytes.slice().buffer };
}

function windows1252(text: string): Uint8Array {
  // Latin-1 range only, which matches Windows-1252 for these characters.
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

describe("manual upload", () => {
  it("reads UTF-8 files and guesses the language from the name", async () => {
    const track = await readSubtitleUpload(
      upload("Movie.2024.es.srt", new TextEncoder().encode(SRT)),
    );
    expect(track).toMatchObject({
      providerId: "manual",
      format: "srt",
      lang: "es",
      encoding: "utf-8",
    });
    expect(track.cues[0]).toMatchObject({ startMs: 1000, endMs: 2500, text: "¿Qué tal, señor?" });
  });

  it("falls back to Windows-1252 for legacy Spanish files", async () => {
    const track = await readSubtitleUpload(upload("old.spa.srt", windows1252(SRT)));
    expect(track.encoding).toBe("windows-1252");
    expect(track.lang).toBe("es");
    expect(track.cues[0]?.text).toBe("¿Qué tal, señor?");
  });

  it("decodes Windows-1252-only characters (euro sign, curly quotes)", () => {
    expect(decodeSubtitleBytes(Uint8Array.from([0x80, 0x20, 0x93, 0x61, 0x94]))).toEqual({
      text: "€ \u201ca\u201d",
      encoding: "windows-1252",
    });
  });

  it("strips BOMs for UTF-8 and UTF-16BE", () => {
    expect(decodeSubtitleBytes(Uint8Array.from([0xef, 0xbb, 0xbf, 0x48, 0x69]))).toEqual({
      text: "Hi",
      encoding: "utf-8",
    });
    expect(decodeSubtitleBytes(Uint8Array.from([0xfe, 0xff, 0, 0x48, 0, 0x69]))).toEqual({
      text: "Hi",
      encoding: "utf-16be",
    });
  });

  it("decodes UTF-16 with a BOM", () => {
    const body = new Uint8Array(Array.from("Hi", (c) => [c.charCodeAt(0), 0]).flat());
    expect(decodeSubtitleBytes(Uint8Array.from([0xff, 0xfe, ...body]))).toEqual({
      text: "Hi",
      encoding: "utf-16le",
    });
  });

  it("rejects other file types and oversized files before reading them", async () => {
    let read = false;
    const spy = (name: string, size: number): UploadLike => ({
      name,
      size,
      arrayBuffer: async () => {
        read = true;
        return new ArrayBuffer(0);
      },
    });
    await expect(readSubtitleUpload(spy("movie.ass", 10))).rejects.toMatchObject({
      code: "unsupported-type",
    });
    await expect(readSubtitleUpload(spy("movie.srt", MAX_UPLOAD_BYTES + 1))).rejects.toBeInstanceOf(
      UploadError,
    );
    expect(read).toBe(false);
  });

  it("re-checks the real byte length when the declared size lies", async () => {
    const bytes = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    await expect(readSubtitleUpload(upload("big.srt", bytes, 10))).rejects.toMatchObject({
      code: "too-large",
    });
  });

  it.each([
    ["Show.S01E02.en.srt", "en"],
    ["Show.S01E02.eng.sdh.srt", "en"],
    ["film.FRE.vtt", "fr"],
    ["film.srt", undefined],
    ["film.xyz.srt", undefined],
    ["film.hi.srt", undefined],
    ["film.cc.srt", undefined],
  ])("guesses language of %s", (name, lang) => {
    expect(guessLanguage(name)).toBe(lang);
  });
});

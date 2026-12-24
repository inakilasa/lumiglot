// Reads the learner's own .srt/.vtt file (M8-T4). The file is untrusted: size first, then text,
// then the shared parser with its limits; only plain cues come out. Nothing is sent anywhere.
import type { Cue } from "@lumiglot/core";
import { parseSubtitles, SubtitleParseError } from "@lumiglot/subtitles";
import { OWN_LIMITS } from "../shared/own-subs";

export type OwnFileProblem = "tooLarge" | "empty" | "notSubtitles" | "tooManyLines" | "unreadable";

export type OwnFileResult =
  { ok: true; name: string; cues: Cue[] } | { ok: false; problem: OwnFileProblem };

/** A shown file name: no control characters, short. */
export function cleanName(name: string): string {
  let out = "";
  for (const char of name) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x20 && code !== 0x7f && !(code >= 0x200e && code <= 0x202e)) out += char;
  }
  return out.trim().slice(0, OWN_LIMITS.maxName) || "—";
}

/** UTF-8 first; a file that is not valid UTF-8 is read as Windows-1252 (common for old .srt files). */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Cues in the shape the extension keeps (ids short, text capped, sane times). */
export function keepCues(cues: readonly Cue[]): Cue[] {
  return cues
    .filter((c) => c.startMs >= 0 && c.endMs >= c.startMs && c.endMs <= OWN_LIMITS.maxMs)
    .map((c, i) => ({
      id: String(i + 1),
      startMs: Math.round(c.startMs),
      endMs: Math.round(c.endMs),
      text: c.text.slice(0, OWN_LIMITS.maxCueText),
    }));
}

export function parseOwnText(
  text: string,
): { ok: true; cues: Cue[] } | { ok: false; problem: OwnFileProblem } {
  try {
    const cues = keepCues(parseSubtitles(text).cues);
    if (cues.length === 0) return { ok: false, problem: "notSubtitles" };
    if (cues.length > OWN_LIMITS.maxCues) return { ok: false, problem: "tooManyLines" };
    return { ok: true, cues };
  } catch (error) {
    if (error instanceof SubtitleParseError) {
      if (error.code === "too-large") return { ok: false, problem: "tooLarge" };
      if (error.code === "too-many-cues") return { ok: false, problem: "tooManyLines" };
      return { ok: false, problem: "notSubtitles" };
    }
    return { ok: false, problem: "unreadable" };
  }
}

export async function readOwnFile(file: File): Promise<OwnFileResult> {
  if (file.size > OWN_LIMITS.maxFileBytes) return { ok: false, problem: "tooLarge" };
  if (file.size === 0) return { ok: false, problem: "empty" };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, problem: "unreadable" };
  }
  const parsed = parseOwnText(decodeText(bytes));
  return parsed.ok ? { ok: true, name: cleanName(file.name), cues: parsed.cues } : parsed;
}

import type { Cue } from "@lumiglot/core";
import { SUBTITLE_LIMITS, SubtitleParseError } from "./limits";
import { cleanCueText, normaliseNewlines } from "./text";
import { parseTimestamp } from "./timestamp";

export type SubtitleFormat = "srt" | "vtt";

export interface ParsedSubtitles {
  format: SubtitleFormat;
  cues: Cue[];
}

interface DraftCue {
  startMs: number;
  endMs: number;
  lines: string[];
}

const INDEX_LINE = /^\s*\d+\s*$/;

/** "start --> end [settings]" → times, or `undefined` if the line is not a timing line. */
function parseTimingLine(line: string): { startMs: number; endMs: number } | undefined {
  const arrow = line.indexOf("-->");
  if (arrow < 0) return undefined;
  const startMs = parseTimestamp(line.slice(0, arrow));
  const endToken =
    line
      .slice(arrow + 3)
      .trim()
      .split(/\s/, 1)[0] ?? "";
  const endMs = parseTimestamp(endToken);
  return startMs === undefined || endMs === undefined ? undefined : { startMs, endMs };
}

function toCue(draft: DraftCue): Omit<Cue, "id"> | undefined {
  const text = cleanCueText(draft.lines);
  if (text === "" || draft.endMs < draft.startMs) return undefined;
  return { startMs: draft.startMs, endMs: draft.endMs, text };
}

/** Line scanner shared by SRT and VTT: a cue is a timing line plus the text lines after it. */
function scanCues(lines: readonly string[]): Omit<Cue, "id">[] {
  const cues: Omit<Cue, "id">[] = [];
  let current: DraftCue | undefined;
  const flush = () => {
    const cue = current && toCue(current);
    current = undefined;
    if (!cue) return;
    if (cues.length >= SUBTITLE_LIMITS.maxCues) {
      throw new SubtitleParseError("too-many-cues", `More than ${SUBTITLE_LIMITS.maxCues} cues`);
    }
    cues.push(cue);
  };

  for (const line of lines) {
    const timing = parseTimingLine(line);
    if (timing) {
      // Missing blank line before the next cue: its index number ended up in our text.
      // Ambiguous by nature: a cue whose last line is only a number ("1984") loses it here.
      if (current && INDEX_LINE.test(current.lines.at(-1) ?? "")) current.lines.pop();
      flush();
      current = { ...timing, lines: [] };
    } else if (line.trim() === "") {
      flush();
    } else {
      current?.lines.push(line); // lines outside a cue (headers, NOTE, indexes) are ignored
    }
  }
  flush();
  return cues;
}

export function detectFormat(input: string): SubtitleFormat {
  return /^﻿?WEBVTT(?:[ \t\r\n]|$)/.test(input) ? "vtt" : "srt";
}

/**
 * Parse untrusted SRT or WebVTT text into plain-text cues sorted by start time.
 * Tolerates BOM, CRLF/CR, bad numbering, missing or extra blank lines and styling tags.
 * @throws SubtitleParseError when limits are exceeded or no cue is found.
 */
export function parseSubtitles(input: string): ParsedSubtitles {
  if (input.length > SUBTITLE_LIMITS.maxChars) {
    throw new SubtitleParseError(
      "too-large",
      `Subtitle file is longer than ${SUBTITLE_LIMITS.maxChars} characters`,
    );
  }
  const format = detectFormat(input);
  const cues = scanCues(normaliseNewlines(input).split("\n"))
    .sort((a, b) => a.startMs - b.startMs)
    .map((cue, index) => ({ id: String(index + 1), ...cue }));
  if (cues.length === 0) throw new SubtitleParseError("no-cues", "No subtitle cues found");
  return { format, cues };
}

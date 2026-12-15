import type { Cue } from "@lumiglot/core";
import { formatTimestamp } from "./timestamp";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

/**
 * Cue text as it may appear in a file: markup characters escaped (the parser decodes them back),
 * no blank lines (they end a cue) and no "-->" (it would read as a timing line).
 */
function safeText(text: string): string {
  return text
    .split("\n")
    .map((line) => line.trim().replaceAll("-->", "->"))
    .filter((line) => line !== "")
    .join("\n")
    .replace(/[&<>]/g, (c) => ESCAPES[c] ?? c);
}

function serializeCue(cue: Cue, separator: "," | "."): string {
  const timing = `${formatTimestamp(cue.startMs, separator)} --> ${formatTimestamp(cue.endMs, separator)}`;
  return `${timing}\n${safeText(cue.text)}\n`;
}

export function serializeSrt(cues: readonly Cue[]): string {
  return cues.map((cue, index) => `${index + 1}\n${serializeCue(cue, ",")}`).join("\n");
}

export function serializeVtt(cues: readonly Cue[]): string {
  return `WEBVTT\n\n${cues.map((cue) => serializeCue(cue, ".")).join("\n")}`;
}

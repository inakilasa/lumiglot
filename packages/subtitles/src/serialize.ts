import type { Cue } from "@lumiglot/core";
import { formatTimestamp } from "./timestamp";

export function serializeSrt(cues: readonly Cue[]): string {
  return cues
    .map(
      (cue, index) =>
        `${index + 1}\n${formatTimestamp(cue.startMs, ",")} --> ${formatTimestamp(cue.endMs, ",")}\n${cue.text}\n`,
    )
    .join("\n");
}

const VTT_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

export function serializeVtt(cues: readonly Cue[]): string {
  const body = cues
    .map(
      (cue) =>
        `${formatTimestamp(cue.startMs, ".")} --> ${formatTimestamp(cue.endMs, ".")}\n${cue.text.replace(/[&<>]/g, (c) => VTT_ESCAPES[c] ?? c)}\n`,
    )
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

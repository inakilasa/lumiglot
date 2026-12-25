import type { Cue } from "@lumiglot/core";
import { formatTimestamp } from "../timestamp";

/**
 * SRT for a player: UTF-8 text with "\n" ends and no BOM. Text is written as is (no "&amp;"
 * escapes, which a TV would show); `sanitize` has already removed what could break the file.
 */
export function serializeTvSrt(cues: readonly Cue[]): string {
  return cues
    .map((cue, i) => {
      const start = formatTimestamp(cue.startMs, ",");
      const end = formatTimestamp(cue.endMs, ",");
      return `${i + 1}\n${start} --> ${end}\n${cue.text}\n`;
    })
    .join("\n");
}

import { readSubtitleUpload } from "@lumiglot/providers";
import { serializeSrt } from "@lumiglot/subtitles";

/** The text of an .srt or .vtt file whatever its encoding, or null when it is something else. */
export async function readSubtitleFile(file: File): Promise<string | null> {
  try {
    const { cues } = await readSubtitleUpload(file);
    return cues.length > 0 ? serializeSrt(cues) : null;
  } catch {
    return null;
  }
}

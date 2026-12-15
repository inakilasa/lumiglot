/** Hard limits for untrusted subtitle files (see docs/SECURITY-MODEL.md). */
export const SUBTITLE_LIMITS = {
  /** Max input length in UTF-16 code units (~2 MB of text). Check `File.size` before reading too. */
  maxChars: 2 * 1024 * 1024,
  maxCues: 10_000,
  /** Longer cue text is truncated: real cues are a few lines. */
  maxCueTextChars: 1_000,
} as const;

export type SubtitleErrorCode = "too-large" | "too-many-cues" | "no-cues";

export class SubtitleParseError extends Error {
  constructor(
    readonly code: SubtitleErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SubtitleParseError";
  }
}

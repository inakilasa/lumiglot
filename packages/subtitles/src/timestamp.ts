// Timestamps: SRT "HH:MM:SS,mmm", VTT "HH:MM:SS.mmm" or "MM:SS.mmm". Parsing is tolerant
// ("," or "." with a 1–3 digit fraction, or ":" with exactly 3 digits as some broken files do;
// 1–3 digit hours) and linear-time (no nested quantifiers).
const TIMESTAMP = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3})|:(\d{3}))?$/;

const MS_PER_SECOND = 1_000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

/** Milliseconds for a timestamp, or `undefined` if it is not one. */
export function parseTimestamp(raw: string): number | undefined {
  const match = TIMESTAMP.exec(raw.trim());
  if (!match) return undefined;
  const [, hours = "0", minutes = "0", seconds = "0", decimal, colonMillis] = match;
  const fraction = decimal ?? colonMillis ?? "0";
  const minutesN = Number(minutes);
  const secondsN = Number(seconds);
  if (minutesN > 59 || secondsN > 59) return undefined;
  // "5" after the separator means 500 ms, "05" means 50 ms.
  const ms = Number(fraction.padEnd(3, "0"));
  return Number(hours) * MS_PER_HOUR + minutesN * MS_PER_MINUTE + secondsN * MS_PER_SECOND + ms;
}

/** "HH:MM:SS<sep>mmm" with at least two hour digits. */
export function formatTimestamp(totalMs: number, separator: "," | "."): string {
  const ms = Math.max(0, Math.round(totalMs));
  const hours = Math.floor(ms / MS_PER_HOUR);
  const minutes = Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE);
  const seconds = Math.floor((ms % MS_PER_MINUTE) / MS_PER_SECOND);
  const millis = ms % MS_PER_SECOND;
  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}${separator}${pad(millis, 3)}`;
}

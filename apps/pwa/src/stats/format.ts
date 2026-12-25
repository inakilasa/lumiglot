import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";

/** "45 min" or "2 h 05 min". Rounds to whole minutes. */
export function formatMinutes(seconds: number, t: Translate): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return fill(t("progress.min"), { n: String(minutes) });
  return fill(t("progress.hourMin"), {
    h: String(Math.floor(minutes / 60)),
    m: String(minutes % 60).padStart(2, "0"),
  });
}

/** A day key as a short local date ("Mon 5 May"); the key already is the local day. */
export function dayLabel(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
}

/** "fr" as "French" / "francés"; the code itself when the browser does not know it. */
export function languageName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

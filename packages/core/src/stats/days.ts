// Calendar days as plain "YYYY-MM-DD" keys in a named IANA time zone (never the machine's).
// Day arithmetic works on the key itself, so daylight-saving changes cannot skip or repeat a day.
const DAY_MS = 86_400_000;
const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let found = formatters.get(timeZone);
  if (found === undefined) {
    try {
      found = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    } catch {
      return formatterFor("UTC"); // an unknown zone name must not break recording
    }
    formatters.set(timeZone, found);
  }
  return found;
}

/** The local calendar day of an instant in `timeZone`. */
export function dayKey(ms: number, timeZone: string): string {
  const parts = formatterFor(timeZone).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year").padStart(4, "0")}-${get("month")}-${get("day")}`;
}

export function isDayKey(value: string): boolean {
  const match = KEY.exec(value);
  if (match === null) return false;
  return keyOfDayNumber(dayNumber(value)) === value;
}

/** Whole days since 1970-01-01 of a valid key (UTC arithmetic: no daylight saving involved). */
export function dayNumber(key: string): number {
  const match = KEY.exec(key);
  if (match === null) return Number.NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS;
}

export function keyOfDayNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(key: string, days: number): string {
  return keyOfDayNumber(dayNumber(key) + days);
}

/** `count` keys ending at `end`, oldest first. */
export function lastDays(end: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(end, i - count + 1));
}

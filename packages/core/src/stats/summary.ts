// What the "Your progress" screen shows, from stored rows. Pure: today and zone come from the caller.
import { dayKey, dayNumber, lastDays } from "./days";
import type { StatsDay } from "./record";

/** A day counts for the streak with this much real activity (fixed, small, on purpose). */
export const ACTIVE_MIN_SECONDS = 300;
export const ACTIVE_MIN_REVIEWS = 5;
export const CHART_DAYS = 14;
export const WEEK_DAYS = 7;

export interface Totals {
  watchedSec: number;
  wordsSaved: number;
  reviews: number;
  blindPassed: number;
  blindAsked: number;
  spoken: number;
}
export interface DaySummary extends Totals {
  day: string;
}
const ZERO: Totals = {
  watchedSec: 0,
  wordsSaved: 0,
  reviews: 0,
  blindPassed: 0,
  blindAsked: 0,
  spoken: 0,
};

export function isActiveDay(day: Totals): boolean {
  return day.watchedSec >= ACTIVE_MIN_SECONDS || day.reviews >= ACTIVE_MIN_REVIEWS;
}

/** Rows of one language plus saved-word dates, folded into one entry per day. */
export function perDay(
  rows: readonly StatsDay[],
  savedAt: readonly number[],
  timeZone: string,
): Map<string, DaySummary> {
  const days = new Map<string, DaySummary>();
  const of = (day: string) => {
    const found = days.get(day) ?? { ...ZERO, day };
    days.set(day, found);
    return found;
  };
  for (const row of rows) {
    const d = of(row.day);
    d.watchedSec += row.watchedSec;
    d.reviews += row.reviews;
    d.blindPassed += row.blindPassed;
    d.blindAsked += row.blindAsked;
    d.spoken += row.spoken;
  }
  for (const at of savedAt) of(dayKey(at, timeZone)).wordsSaved += 1;
  return days;
}

export function sumTotals(days: Iterable<Totals>): Totals {
  const total = { ...ZERO };
  for (const d of days) for (const k of Object.keys(total) as (keyof Totals)[]) total[k] += d[k];
  return total;
}

/**
 * Consecutive active days with one grace day: a single missed day between two active days does
 * not break the chain, and today may still be empty. Days after `today` (a clock set back) are
 * ignored. The result is the number of active days in the chain.
 */
export function streakOf(activeDays: Iterable<string>, today: string): number {
  const end = dayNumber(today);
  const numbers = [...new Set(activeDays)].map(dayNumber).filter((n) => n <= end);
  numbers.sort((a, b) => b - a);
  const [latest] = numbers;
  if (latest === undefined || end - latest > 2) return 0;
  let length = 1;
  for (let i = 1; i < numbers.length && (numbers[i - 1] ?? 0) - (numbers[i] ?? 0) <= 2; i++)
    length++;
  return length;
}

/** The language studied most recently (most watched on a tie), else `fallback`. */
export function latestLang(rows: readonly StatsDay[], fallback: string): string {
  let best: StatsDay | undefined;
  for (const row of rows) {
    const newer = best === undefined || row.day > best.day;
    if (newer || (row.day === best?.day && row.watchedSec > best.watchedSec)) best = row;
  }
  return best?.lang ?? fallback;
}

export interface ProgressSummary {
  lang: string;
  chart: DaySummary[];
  week: Totals;
  total: Totals;
  streak: number;
  hasData: boolean;
}

export function summarize(
  rows: readonly StatsDay[],
  savedAt: readonly number[],
  lang: string,
  now: number,
  timeZone: string,
): ProgressSummary {
  const days = perDay(
    rows.filter((row) => row.lang === lang),
    savedAt,
    timeZone,
  );
  const today = dayKey(now, timeZone);
  const shown = (day: string) => days.get(day) ?? { ...ZERO, day };
  const upToToday = [...days.values()].filter((d) => dayNumber(d.day) <= dayNumber(today));
  return {
    lang,
    chart: lastDays(today, CHART_DAYS).map(shown),
    week: sumTotals(lastDays(today, WEEK_DAYS).map(shown)),
    total: sumTotals(upToToday),
    streak: streakOf(
      upToToday.filter(isActiveDay).map((d) => d.day),
      today,
    ),
    hasData: upToToday.length > 0,
  };
}

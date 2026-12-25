import { describe, expect, it } from "vitest";
import { addDays, dayKey, dayNumber, isDayKey, lastDays } from "./days";
import { addDelta, capStats, emptyDay, mergeStats, statsDaySchema } from "./record";
import { latestLang, streakOf, summarize } from "./summary";
import { accumulate, drain, MAX_STEP_MS, stepMs } from "./watch-time";

const MADRID = "Europe/Madrid";
const at = (iso: string) => Date.parse(iso);
const key = { day: "2026-05-01", lang: "en", device: "abcd1234" };

describe("day keys", () => {
  it("uses the named zone, not the machine's", () => {
    expect(dayKey(at("2026-06-10T22:30:00Z"), MADRID)).toBe("2026-06-11");
    expect(dayKey(at("2026-06-10T22:30:00Z"), "America/New_York")).toBe("2026-06-10");
    expect(dayKey(at("2026-06-10T22:30:00Z"), "Not/AZone")).toBe("2026-06-10"); // falls back to UTC
  });
  it("changes day at local midnight on the spring-forward day (23 h)", () => {
    expect(dayKey(at("2026-03-28T22:59:00Z"), MADRID)).toBe("2026-03-28");
    expect(dayKey(at("2026-03-28T23:00:00Z"), MADRID)).toBe("2026-03-29");
    expect(dayKey(at("2026-03-29T21:59:00Z"), MADRID)).toBe("2026-03-29");
    expect(dayKey(at("2026-03-29T22:00:00Z"), MADRID)).toBe("2026-03-30");
  });
  it("changes day at local midnight on the fall-back day (25 h)", () => {
    expect(dayKey(at("2026-10-24T22:00:00Z"), MADRID)).toBe("2026-10-25");
    expect(dayKey(at("2026-10-25T22:59:00Z"), MADRID)).toBe("2026-10-25");
    expect(dayKey(at("2026-10-25T23:00:00Z"), MADRID)).toBe("2026-10-26");
  });
  it("crosses a month and a year", () => {
    expect(dayKey(at("2026-01-31T23:00:00Z"), MADRID)).toBe("2026-02-01");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(lastDays("2026-03-02", 4)).toEqual([
      "2026-02-27",
      "2026-02-28",
      "2026-03-01",
      "2026-03-02",
    ]);
  });
  it("counts days across daylight saving without skipping or repeating", () => {
    expect(dayNumber("2026-03-30") - dayNumber("2026-03-28")).toBe(2);
    expect(lastDays("2026-10-26", 3)).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
  });
  it("validates keys", () => {
    expect(isDayKey("2026-02-30")).toBe(false);
    expect(isDayKey("2026-2-3")).toBe(false);
    expect(isDayKey("2026-02-28")).toBe(true);
  });
});

describe("watch time", () => {
  it("adds real elapsed time, never negative, capped for a frozen page", () => {
    expect(stepMs(1_000, 6_000)).toBe(5_000);
    expect(stepMs(6_000, 1_000)).toBe(0); // clock set backwards
    expect(stepMs(1_000, 1_000)).toBe(0);
    expect(stepMs(0, 3 * 3_600_000)).toBe(MAX_STEP_MS);
    expect(stepMs(Number.NaN, 5)).toBe(0);
  });
  it("closes the pending total when the day changes", () => {
    const first = accumulate(null, "2026-05-01", 4_000);
    const same = accumulate(first.pending, "2026-05-01", 1_500);
    expect(same).toEqual({ pending: { day: "2026-05-01", ms: 5_500 }, closed: null });
    const next = accumulate(same.pending, "2026-05-02", 2_000);
    expect(next.closed).toEqual({ day: "2026-05-01", ms: 5_500 });
    expect(next.pending).toEqual({ day: "2026-05-02", ms: 2_000 });
  });
  it("drains whole seconds and keeps the rest", () => {
    expect(drain({ day: "d", ms: 5_500 })).toEqual({ seconds: 5, rest: { day: "d", ms: 500 } });
  });
});

describe("records", () => {
  it("adds deltas, ignoring negatives and clamping", () => {
    const row = addDelta(emptyDay(key), { watchedSec: 90, reviews: 2, spoken: -5 });
    expect(row).toMatchObject({
      id: "2026-05-01|en|abcd1234",
      watchedSec: 90,
      reviews: 2,
      spoken: 0,
    });
    expect(addDelta(row, { watchedSec: 999_999 }).watchedSec).toBe(86_400);
    expect(statsDaySchema.safeParse(row).success).toBe(true);
  });
  it("rejects rows with a bad day or negative counters", () => {
    expect(statsDaySchema.safeParse({ ...emptyDay(key), day: "2026-13-01" }).success).toBe(false);
    expect(statsDaySchema.safeParse({ ...emptyDay(key), reviews: -1 }).success).toBe(false);
  });
  it("merge keeps the larger counter of the same device and day, never the sum", () => {
    const a = addDelta(emptyDay(key), { watchedSec: 600, reviews: 1 });
    const b = addDelta(emptyDay(key), { watchedSec: 300, reviews: 4 });
    const once = mergeStats([a], [b]);
    expect(once).toHaveLength(1);
    expect(once[0]).toMatchObject({ watchedSec: 600, reviews: 4 });
    expect(mergeStats(once, [b])).toEqual(once); // importing again changes nothing
  });
  it("merge keeps another device's row apart", () => {
    const other = addDelta(emptyDay({ ...key, device: "zzzz9999" }), { watchedSec: 120 });
    expect(mergeStats([emptyDay(key)], [other])).toHaveLength(2);
  });
});

describe("row cap", () => {
  it("keeps the newest days when over the limit", () => {
    const rows = ["2026-01-03", "2026-01-01", "2026-01-02"].map((day) => emptyDay({ ...key, day }));
    expect(capStats(rows, 2).map((r) => r.day)).toEqual(["2026-01-03", "2026-01-02"]);
    expect(mergeStats(rows, []).length).toBe(3);
  });
});

describe("streak", () => {
  const today = "2026-05-10";
  it("is 0 with nothing, or when the last active day is 3 or more days back", () => {
    expect(streakOf([], today)).toBe(0);
    expect(streakOf(["2026-05-07"], today)).toBe(0);
  });
  it("lets today be empty and survives one missed day", () => {
    expect(streakOf(["2026-05-09", "2026-05-08"], today)).toBe(2);
    expect(streakOf(["2026-05-08", "2026-05-07"], today)).toBe(2); // yesterday missed: grace
    expect(streakOf(["2026-05-10", "2026-05-08", "2026-05-06"], today)).toBe(3);
  });
  it("breaks after two missed days in a row", () => {
    expect(streakOf(["2026-05-10", "2026-05-09", "2026-05-06"], today)).toBe(2);
  });
  it("ignores days after today (clock set back) and duplicates", () => {
    expect(streakOf(["2026-05-20", "2026-05-09", "2026-05-09"], today)).toBe(1);
  });
  it("works across a month change and the daylight-saving day", () => {
    expect(streakOf(["2026-03-31", "2026-04-01"], "2026-04-01")).toBe(2);
    expect(streakOf(["2026-03-28", "2026-03-29", "2026-03-30"], "2026-03-30")).toBe(3);
  });
});

describe("summarize", () => {
  const device = "abcd1234";
  const row = (day: string, delta: Parameters<typeof addDelta>[1], lang = "en") =>
    addDelta(emptyDay({ day, lang, device }), delta);
  const now = at("2026-05-10T10:00:00Z");

  it("is empty with no data", () => {
    const s = summarize([], [], "en", now, MADRID);
    expect(s.hasData).toBe(false);
    expect(s.chart).toHaveLength(14);
    expect(s.chart.at(-1)?.day).toBe("2026-05-10");
    expect(s.streak).toBe(0);
  });
  it("splits week and total, one language only, and adds two devices", () => {
    const rows = [
      row("2026-05-10", { watchedSec: 600, reviews: 5 }),
      { ...row("2026-05-10", { watchedSec: 60 }), device: "other999", id: "x" },
      row("2026-05-01", { watchedSec: 1200 }),
      row("2026-05-09", { watchedSec: 9999 }, "fr"),
    ];
    const s = summarize(
      rows,
      [at("2026-05-10T08:00:00Z"), at("2026-05-02T08:00:00Z")],
      "en",
      now,
      MADRID,
    );
    expect(s.week).toMatchObject({ watchedSec: 660, reviews: 5, wordsSaved: 1 });
    expect(s.total).toMatchObject({ watchedSec: 1860, wordsSaved: 2 });
    expect(s.streak).toBe(1);
    expect(s.hasData).toBe(true);
  });
  it("follows the language studied last, not a fixed one", () => {
    expect(latestLang([], "en")).toBe("en");
    const en = row("2026-05-08", { watchedSec: 9000 });
    const fr = row("2026-05-09", { watchedSec: 60 }, "fr");
    expect(latestLang([fr, en], "en")).toBe("fr");
    expect(latestLang([fr, row("2026-05-09", { watchedSec: 600 }, "it")], "en")).toBe("it");
  });
  it("does not let days after today count (clock set back)", () => {
    const s = summarize([row("2026-06-01", { watchedSec: 9000 })], [], "en", now, MADRID);
    expect(s.total.watchedSec).toBe(0);
    expect(s.hasData).toBe(false);
  });
});

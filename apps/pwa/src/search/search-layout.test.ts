import { describe, expect, it } from "vitest";
import { highlightLine, labelRows, timelinePercent } from "./search-layout";

describe("search layout", () => {
  it("maps film time to a bounded percent", () => {
    expect(timelinePercent(3_600_000, 7_200_000)).toBe(50);
    expect(timelinePercent(9_000_000, 7_200_000)).toBe(100);
    expect(timelinePercent(1, 0)).toBe(0);
  });

  it("puts close labels on different rows and far ones on the same", () => {
    expect(labelRows([10, 12, 50, 11], 18)).toEqual([0, 2, 0, 1]);
    expect(labelRows([10, 40], 18)).toEqual([0, 0]);
    expect(Math.max(...labelRows([1, 2, 3, 4, 5, 6, 7], 18))).toBe(3);
  });

  it("highlights matched words, folding case and accents, and keeps it short", () => {
    const parts = highlightLine("¿Dónde están las LLAVES, dime?", ["donde", "llaves"]);
    expect(parts.filter((p) => p.hit).map((p) => p.text.trim())).toEqual(["¿Dónde", "LLAVES,"]);
    const long = highlightLine(`${"word ".repeat(40)}target`, ["target"]);
    expect(long.map((p) => p.text).join("").length).toBeLessThan(80);
  });

  it("never treats markup as markup", () => {
    const parts = highlightLine("<img src=x onerror=alert(1)> hello", ["hello"]);
    expect(parts.map((p) => p.text).join("")).toContain("onerror=alert(1)>");
  });
});

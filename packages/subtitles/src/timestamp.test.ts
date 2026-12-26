import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatTimestamp, parseTimestamp } from "./timestamp";

describe("timestamps", () => {
  it.each([
    ["00:00:01,000", 1000],
    ["01:02:03.456", 3_723_456],
    ["02:03.456", 123_456],
    ["0:00:02,5", 2500],
    ["00:00:02,05", 2050],
    ["100:00:00,000", 360_000_000],
    ["00:00:05", 5000],
    ["00:00:01:500", 1500],
  ])("parses %s", (raw, ms) => {
    expect(parseTimestamp(raw)).toBe(ms);
  });

  it.each(["", "abc", "00:61:00,000", "00:00:61,000", "1:2:3:4", "00:00:01,0000", "-00:00:01,000"])(
    "rejects %j",
    (raw) => {
      expect(parseTimestamp(raw)).toBeUndefined();
    },
  );

  it("formats SRT and VTT styles", () => {
    expect(formatTimestamp(3_723_456, ",")).toBe("01:02:03,456");
    expect(formatTimestamp(5, ".")).toBe("00:00:00.005");
  });

  it("parse ∘ format is the identity", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 999 * 3_600_000 }),
        fc.constantFrom(",", "."),
        (ms, sep) => {
          expect(parseTimestamp(formatTimestamp(ms, sep as "," | "."))).toBe(ms);
        },
      ),
    );
  });
});

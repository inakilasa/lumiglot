import { expect, it } from "vitest";
import { offsetFrom } from "./timing-offset";

it("moves a line to the moment it was heard, on top of the earlier adjustment", () => {
  // Shown at 60 s with lines already 2 s late; heard at 63 s: 5 s late in all.
  expect(offsetFrom(2_000, 60_000, 63_000)).toBe(5_000);
  expect(offsetFrom(0, 10_000, 9_500)).toBe(-500);
  expect(offsetFrom(0, 0, 9_000_000)).toBe(600_000);
});

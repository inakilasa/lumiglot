import { describe, expect, it } from "vitest";
import { DEFAULT_MIC_PREFS, parseMicPrefs } from "./prefs";

describe("parseMicPrefs", () => {
  it("reads stored values", () => {
    expect(parseMicPrefs('{"noticeAccepted":true,"batterySaver":true}')).toEqual({
      noticeAccepted: true,
      batterySaver: true,
    });
  });

  it.each([null, "", "nope", "[]", "42", '{"noticeAccepted":"yes"}'])("defaults on %j", (raw) => {
    expect(parseMicPrefs(raw)).toEqual(DEFAULT_MIC_PREFS);
  });

  it("never treats a non-true value as consent", () => {
    expect(parseMicPrefs('{"noticeAccepted":1}').noticeAccepted).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { cleanCueText, normaliseNewlines } from "./text";

describe("cleanCueText", () => {
  it("strips HTML-like tags", () => {
    expect(cleanCueText(["<i>Hi</i>"])).toBe("Hi");
  });

  it("strips ASS override tags", () => {
    expect(cleanCueText(["{\\an8}Top"])).toBe("Top");
  });

  it("decodes supported HTML entities", () => {
    expect(cleanCueText(["Tom &amp; Jerry"])).toBe("Tom & Jerry");
  });

  it("leaves unknown HTML entities unchanged", () => {
    expect(cleanCueText(["&copy;"])).toBe("&copy;");
  });

  it("collapses repeated spaces and tabs", () => {
    expect(cleanCueText(["hello   \t  world"])).toBe("hello world");
  });

  it("drops blank lines and joins remaining lines with LF", () => {
    expect(cleanCueText(["  first  ", "", "   ", "second"])).toBe("first\nsecond");
  });
});

describe("normaliseNewlines", () => {
  it("converts CRLF and lone CR line endings to LF", () => {
    expect(normaliseNewlines("a\r\nb\rc")).toBe("a\nb\nc");
  });

  it("removes a leading BOM", () => {
    expect(normaliseNewlines("\uFEFFfirst\nsecond")).toBe("first\nsecond");
  });
});

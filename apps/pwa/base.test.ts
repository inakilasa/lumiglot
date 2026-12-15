import { describe, expect, it } from "vitest";
import { resolveBase } from "./base";

describe("resolveBase", () => {
  it.each([
    [undefined, "/"],
    ["", "/"],
    ["/", "/"],
    ["/lumiglot/", "/lumiglot/"],
    ["/a/b-c/", "/a/b-c/"],
  ])("accepts %j → %s", (input, expected) => {
    expect(resolveBase(input)).toBe(expected);
  });

  it.each([
    "lumiglot/",
    "/lumiglot",
    "https://evil.example/",
    "//evil.example/",
    "/../",
    "/./",
    "/a b/",
  ])("rejects %j", (input) => {
    expect(() => resolveBase(input)).toThrow(/Invalid PWA_BASE/);
  });
});

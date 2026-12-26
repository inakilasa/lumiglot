import { describe, expect, it } from "vitest";
import { isChunkLoadError } from "./ScreenBoundary.tsx";

describe("isChunkLoadError", () => {
  it("knows the messages browsers give for a file that could not load", () => {
    for (const message of [
      "Failed to fetch dynamically imported module: https://x/assets/A.js",
      "error loading dynamically imported module",
      "Importing a module script failed.",
    ])
      expect(isChunkLoadError(new TypeError(message))).toBe(true);
  });
  it("does not blame a deploy for a bug", () => {
    expect(isChunkLoadError(new TypeError("x is undefined"))).toBe(false);
    expect(isChunkLoadError("boom")).toBe(false);
  });
});

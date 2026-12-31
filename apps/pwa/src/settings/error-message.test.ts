import { ProviderError } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { errorMessage } from "./access";

describe("errorMessage", () => {
  it("tells a failing service apart from a mistake of ours or of the learner", () => {
    const failing = new ProviderError("http", "tmdb", "HTTP 503", 503);
    expect(errorMessage(failing)).toBe("settings.error.service");
    expect(errorMessage(new Error("x"))).toBe("settings.error.generic");
  });
});

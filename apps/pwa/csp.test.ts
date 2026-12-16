import { DEFAULT_RELAY_URL } from "@lumiglot/providers";
import { describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY } from "./csp.ts";

describe("CSP connect-src", () => {
  const connect =
    CONTENT_SECURITY_POLICY.split("; ").find((d) => d.startsWith("connect-src")) ?? "";

  it("allows exactly self, TMDB and the default relay", () => {
    expect(connect.split(" ").slice(1).sort()).toEqual(
      ["'self'", "https://api.themoviedb.org", new URL(DEFAULT_RELAY_URL).origin].sort(),
    );
  });
});

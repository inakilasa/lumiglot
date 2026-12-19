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

describe("CSP script-src", () => {
  const directive = (name: string) =>
    CONTENT_SECURITY_POLICY.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

  it("adds only 'wasm-unsafe-eval' (onnxruntime) to same-origin scripts", () => {
    expect(directive("script-src")).toBe("script-src 'self' 'wasm-unsafe-eval'");
  });

  it("still has no blob:, data:, eval or inline allowances anywhere", () => {
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/blob:|'unsafe-eval'|'unsafe-inline'/);
    expect(directive("script-src")).not.toContain("data:");
    expect(directive("worker-src")).toBe("worker-src 'self'");
  });
});

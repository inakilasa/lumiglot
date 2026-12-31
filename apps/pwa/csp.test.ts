import { DEFAULT_RELAY_URL } from "@lumiglot/providers";
import { describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY, policyWithTestRelay } from "./csp.ts";

describe("CSP connect-src", () => {
  const connect =
    CONTENT_SECURITY_POLICY.split("; ").find((d) => d.startsWith("connect-src")) ?? "";

  it("allows exactly self, TMDB and the default relay (https for subtitles, wss for rooms)", () => {
    const relay = new URL(DEFAULT_RELAY_URL);
    expect(connect.split(" ").slice(1).sort()).toEqual(
      ["'self'", "https://api.themoviedb.org", relay.origin, `wss://${relay.host}`].sort(),
    );
  });

  it("adds a test relay only for a localhost http address", () => {
    expect(policyWithTestRelay(undefined)).toBe(CONTENT_SECURITY_POLICY);
    expect(policyWithTestRelay("http://localhost:8787")).toContain(
      `wss://${new URL(DEFAULT_RELAY_URL).host} ws://localhost:8787;`,
    );
    expect(() => policyWithTestRelay("https://evil.example")).toThrow();
    expect(() => policyWithTestRelay("http://127.0.0.1:8787")).toThrow();
  });
});

describe("CSP img-src", () => {
  it("allows only our own pictures and TMDB's image service", () => {
    expect(CONTENT_SECURITY_POLICY).toContain("; img-src 'self' data: https://image.tmdb.org; ");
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

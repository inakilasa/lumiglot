import { describe, expect, it } from "vitest";
import { backgroundMessageSchema } from "./messages";
import { originPattern, siteOrigin } from "./sites";

describe("sites", () => {
  it("only http(s) pages are sites", () => {
    expect(siteOrigin("https://example.com/watch?v=1")).toBe("https://example.com");
    expect(siteOrigin("chrome://settings")).toBeNull();
    expect(siteOrigin("file:///etc/passwd")).toBeNull();
    expect(siteOrigin(undefined)).toBeNull();
  });

  it("asks for exactly one origin, never a wildcard", () => {
    expect(originPattern("https://example.com")).toBe("https://example.com/*");
    expect(originPattern("http://localhost:8080")).toBe("http://localhost/*");
  });

  it("refuses messages that name more than an origin", () => {
    const bad = { type: "enable-site", origin: "https://*/*", tabId: 1 };
    expect(backgroundMessageSchema.safeParse(bad).success).toBe(false);
    const path = { type: "disable-site", origin: "https://example.com/x" };
    expect(backgroundMessageSchema.safeParse(path).success).toBe(false);
    const ok = { type: "disable-site", origin: "https://example.com" };
    expect(backgroundMessageSchema.safeParse(ok).success).toBe(true);
  });
});

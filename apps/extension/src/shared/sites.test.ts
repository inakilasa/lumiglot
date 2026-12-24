import { describe, expect, it } from "vitest";
import { backgroundMessageSchema, dataMessageSchema } from "./messages";
import { isRefusedSite, originPattern, siteOrigin } from "./sites";

describe("sites", () => {
  it("only http(s) pages are sites", () => {
    expect(siteOrigin("https://example.com/watch?v=1")).toBe("https://example.com");
    expect(siteOrigin("chrome://settings")).toBeNull();
    expect(siteOrigin("file:///etc/passwd")).toBeNull();
    expect(siteOrigin(undefined)).toBeNull();
  });

  it("never runs on a service whose terms are in doubt (ADR-0012)", () => {
    for (const url of [
      "https://www.netflix.com/watch/1",
      "https://netflix.com",
      "https://www.netflix.com./watch/1",
      "https://WWW.NETFLIX.COM/browse",
    ]) {
      expect(siteOrigin(url)).toBeNull();
      expect(isRefusedSite(url)).toBe(true);
    }
    const message = { type: "enable-site", origin: "https://www.netflix.com", tabId: 1 };
    expect(backgroundMessageSchema.safeParse(message).success).toBe(false);
    expect(siteOrigin("https://notnetflix.com/a")).toBe("https://notnetflix.com");
    expect(isRefusedSite("https://example.com/netflix.com")).toBe(false);
    expect(isRefusedSite("chrome://settings")).toBe(false);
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

describe("messages from the page", () => {
  const ok = { type: "lookup", lang: "en", line: "hi", from: 0, to: 0 };
  it("accepts a well-formed lookup and refuses anything else", () => {
    expect(dataMessageSchema.safeParse(ok).success).toBe(true);
    expect(dataMessageSchema.safeParse({ ...ok, line: "x".repeat(2001) }).success).toBe(false);
    expect(dataMessageSchema.safeParse({ ...ok, lang: "en; drop" }).success).toBe(false);
    expect(dataMessageSchema.safeParse({ ...ok, from: -1 }).success).toBe(false);
    expect(dataMessageSchema.safeParse({ type: "export-saved" }).success).toBe(false);
    expect(
      dataMessageSchema.safeParse({ type: "save-word", lang: "en", text: "", sentence: "" })
        .success,
    ).toBe(false);
  });
  it("the page has no message that reads saved words or settings", () => {
    const types = dataMessageSchema.options.map((option) => option.shape.type.value);
    expect(types).toEqual(["lookup", "glosses", "save-word"]);
  });
});

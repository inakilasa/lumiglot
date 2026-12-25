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

  it("refuses the other big services too, by default (ADR-0015)", () => {
    for (const url of [
      "https://www.primevideo.com/detail/X",
      "https://www.disneyplus.com/es-es/browse",
      "https://play.hbomax.com/",
      "https://www.max.com/es/es",
      "https://www.filmin.es/pelicula/x",
      "https://www.amazon.es/gp/video/detail/X",
      "https://www.amazon.com/Prime-Video/b?node=1",
      "https://www.amazon.co.uk/gp/video/storefront",
      "https://www.amazon.de/-/en/gp/video/detail/X",
      "https://www.amazon.com/-/zh_TW/gp/video/x",
      "https://watch.amazon.com/x",
      "https://www.amazon.es/dp/B000",
      "https://www.amazon.com/gp/prime-video/x",
      "https://x.disneyplus.com/a",
      "https://www.filmin.com/",
      "https://www.max.com./es",
    ]) {
      expect(isRefusedSite(url), url).toBe(true);
      expect(siteOrigin(url), url).toBeNull();
    }
    // Look-alike names are not touched.
    for (const url of [
      "https://notamazon.com/",
      "https://amazon.com.evil.test/",
      "https://notmax.com/",
      "https://max.com.evil.test/",
    ])
      expect(isRefusedSite(url), url).toBe(false);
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

import { describe, expect, it } from "vitest";
import { normaliseServerUrl } from "./server-url";

describe("normaliseServerUrl", () => {
  it("adds https, lower-cases the host and drops a trailing slash", () => {
    expect(normaliseServerUrl(" Media.Example.org/jellyfin/ ")).toEqual({
      ok: true,
      url: "https://media.example.org/jellyfin",
    });
    expect(normaliseServerUrl("https://tv.tail1234.ts.net:8920")).toEqual({
      ok: true,
      url: "https://tv.tail1234.ts.net:8920",
    });
  });

  it("refuses http, credentials, queries, fragments and other schemes", () => {
    expect(normaliseServerUrl("http://192.168.1.20:8096")).toEqual({
      ok: false,
      problem: "not-https",
    });
    expect(normaliseServerUrl("javascript:alert(1)")).toEqual({ ok: false, problem: "not-https" });
    expect(normaliseServerUrl("https://me:pw@host.org")).toEqual({
      ok: false,
      problem: "credentials",
    });
    expect(normaliseServerUrl("https://host.org/?a=1")).toEqual({ ok: false, problem: "extra" });
    expect(normaliseServerUrl("https://host.org/#x")).toEqual({ ok: false, problem: "extra" });
    expect(normaliseServerUrl("https://host.org?")).toEqual({ ok: false, problem: "extra" });
    expect(normaliseServerUrl("   ")).toEqual({ ok: false, problem: "empty" });
    expect(normaliseServerUrl("https://")).toEqual({ ok: false, problem: "invalid" });
    expect(normaliseServerUrl(`https://a.org/${"x".repeat(300)}`)).toEqual({
      ok: false,
      problem: "invalid",
    });
  });

  it("accepts http://localhost only when the test build allows it", () => {
    expect(normaliseServerUrl("http://localhost:8097").ok).toBe(false);
    expect(normaliseServerUrl("http://localhost:8097", true)).toEqual({
      ok: true,
      url: "http://localhost:8097",
    });
    expect(normaliseServerUrl("http://127.0.0.1:8097", true).ok).toBe(false);
  });
});

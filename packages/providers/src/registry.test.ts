// Guards for whoever adds a provider: unique ids, safe hosts, a terms link, and a row in docs/PROVIDERS.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalogProviders, subtitleProviders } from "./index";

const all = [...subtitleProviders, ...catalogProviders];
const providersDoc = readFileSync(new URL("../../../docs/PROVIDERS.md", import.meta.url), "utf8");

describe("registered providers", () => {
  it("have unique ids", () => {
    const ids = all.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(all.map((p) => [p.id, p] as const))(
    "%s declares bare hosts and an https terms link",
    (_id, p) => {
      expect(p.hosts.length).toBeGreaterThan(0);
      for (const host of p.hosts) expect(host).toMatch(/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/);
      expect(p.termsUrl.startsWith("https://")).toBe(true);
    },
  );

  it.each(all.map((p) => [p.id, p] as const))("%s has a row in docs/PROVIDERS.md", (_id, p) => {
    expect(providersDoc).toContain(p.displayName);
  });
});

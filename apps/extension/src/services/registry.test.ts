// A site adapter must never claim a service the extension refuses (ADR-0012, ADR-0015).
import { describe, expect, it, vi } from "vitest";
import { REFUSED_DOMAINS } from "../shared/sites";

// The release build (no test page); the registry reads this at import time.
vi.stubGlobal("__TEST_PAGE__", false);
const { ADAPTERS, specificAdapterMatches } = await import("./registry");

const pageOn = (hostname: string) =>
  ({
    location: { hostname },
    documentElement: { hasAttribute: () => false },
  }) as unknown as Document;

describe("adapter registry", () => {
  it("has unique adapter ids and the generic adapter last", () => {
    const ids = ADAPTERS.map((adapter) => adapter.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.at(-1)).toBe("generic");
  });

  it.each(REFUSED_DOMAINS)("no specific adapter matches %s", (domain) => {
    expect(specificAdapterMatches(pageOn(domain))).toBe(false);
    expect(specificAdapterMatches(pageOn(`www.${domain}`))).toBe(false);
  });
});

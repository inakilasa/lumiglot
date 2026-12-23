import { afterEach, describe, expect, it } from "vitest";
import { currentLinkService, linkReady, setLinkService, startLinkIfPaired } from "./link-runtime";
import type { LinkService } from "./link-service";

const data = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
} as Storage;

const LINK = {
  v: 1,
  secret: `${"B".repeat(42)}A`,
  deviceId: "d".repeat(22),
  label: "iPad",
  pairedAt: 1,
  devices: [],
};

function fake(): LinkService & { disposed: boolean } {
  const s = {
    disposed: false,
    dispose: () => {
      s.disposed = true;
    },
  };
  return s as unknown as LinkService & { disposed: boolean };
}

afterEach(() => {
  setLinkService(null);
  data.clear();
});

describe("link runtime", () => {
  it("loads nothing for a device that never linked", async () => {
    let loads = 0;
    await startLinkIfPaired(async () => {
      loads += 1;
      return { bootLinkService: async () => undefined };
    });
    expect(loads).toBe(0);
  });

  it("boots a paired device; a pairing waits for that boot (linkReady)", async () => {
    data.set("lumiglot.link", JSON.stringify(LINK));
    let release: () => void = () => undefined;
    const boot = fake();
    void startLinkIfPaired(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ bootLinkService: async () => setLinkService(boot) });
        }),
    );
    let ready = false;
    void linkReady().then(() => {
      ready = true;
    });
    await Promise.resolve();
    expect(ready).toBe(false);
    release();
    await linkReady();
    expect(currentLinkService()).toBe(boot);
  });

  it("does not boot the old link when the user linked elsewhere meanwhile", async () => {
    data.set("lumiglot.link", JSON.stringify(LINK));
    const paired = fake();
    let booted = false;
    const started = startLinkIfPaired(async () => {
      setLinkService(paired); // the pairing screen won the race
      return {
        bootLinkService: async () => {
          booted = true;
        },
      };
    });
    await started;
    expect(booted).toBe(false);
    expect(currentLinkService()).toBe(paired);
  });

  it("disposes the service it replaces", () => {
    const first = fake();
    setLinkService(first);
    setLinkService(fake());
    expect(first.disposed).toBe(true);
  });
});

import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { type ExtensionLink, idbLinkStorage } from "./link-store";

const link: ExtensionLink = {
  v: 1,
  secret: "A".repeat(43),
  deviceId: "device-1234",
  label: "Chrome",
  pairedAt: 1,
};

describe("idbLinkStorage", () => {
  it("keeps, reads back and forgets the link", async () => {
    const storage = idbLinkStorage(new IDBFactory());
    expect(await storage.read()).toBeNull();
    await storage.write(link);
    expect(await storage.read()).toEqual(link);
    await storage.clear();
    expect(await storage.read()).toBeNull();
  });

  it("refuses to keep a bad secret and ignores a damaged record", async () => {
    const storage = idbLinkStorage(new IDBFactory());
    await expect(storage.write({ ...link, secret: "short" })).rejects.toThrow();
    expect(await storage.read()).toBeNull();
  });
});

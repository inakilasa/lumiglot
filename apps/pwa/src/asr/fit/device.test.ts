import { describe, expect, it } from "vitest";
import { gatherDevice, platformClass } from "./device";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7a) AppleWebKit/537.36 Chrome/131 Mobile";

describe("platformClass", () => {
  it("iPhone, iPad and iPadOS reporting itself as a Mac (touch) are one class", () => {
    expect(platformClass({ userAgent: IPHONE, platform: "iPhone", maxTouchPoints: 5 })).toBe(
      "apple-mobile",
    );
    expect(platformClass({ userAgent: MAC, platform: "MacIntel", maxTouchPoints: 5 })).toBe(
      "apple-mobile",
    );
    expect(platformClass({ userAgent: MAC, platform: "MacIntel", maxTouchPoints: 0 })).toBe(
      "desktop",
    );
  });

  it("Android, anything else desktop", () => {
    expect(platformClass({ userAgent: ANDROID, platform: "Linux armv8l", maxTouchPoints: 5 })).toBe(
      "android",
    );
    expect(
      platformClass({ userAgent: "X11; Linux x86_64", platform: "Linux", maxTouchPoints: 0 }),
    ).toBe("desktop");
  });
});

describe("gatherDevice: hints only, nothing allocated", () => {
  it("uses what the browser gives and leaves out what it does not (Safari: no memory)", async () => {
    const safari = {
      userAgent: IPHONE,
      platform: "iPhone",
      maxTouchPoints: 5,
      hardwareConcurrency: 6,
    };
    const facts = await gatherDevice(async () => 2.5, safari);
    expect(facts).toEqual({ platform: "apple-mobile", cores: 6, sliceMs: 2.5 });
  });

  it("reads free storage as quota minus usage, and survives a failing estimate", async () => {
    const chrome = {
      userAgent: ANDROID,
      platform: "Linux",
      maxTouchPoints: 5,
      deviceMemory: 4,
      storage: { estimate: async () => ({ quota: 3e9, usage: 1e9 }) },
    };
    expect(await gatherDevice(async () => undefined, chrome)).toMatchObject({
      platform: "android",
      memoryGb: 4,
      freeBytes: 2e9,
    });
    const broken = {
      ...chrome,
      deviceMemory: Number.NaN,
      storage: { estimate: () => Promise.reject(new Error("x")) },
    };
    const facts = await gatherDevice(() => Promise.reject(new Error("x")), broken);
    expect(facts.freeBytes).toBeUndefined();
    expect(facts.memoryGb).toBeUndefined();
  });
});

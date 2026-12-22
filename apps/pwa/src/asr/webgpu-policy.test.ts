import { describe, expect, it } from "vitest";
import { isAppleMobile, webGpuOptIn } from "./webgpu-policy";

const device = (userAgent: string, platform: string, maxTouchPoints: number) => ({
  userAgent,
  platform,
  maxTouchPoints,
});

describe("WebGPU policy", () => {
  it("recognises iPhone, iPad and iPadOS reporting itself as a Mac; not a Mac or Android", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15";
    const ipad = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
    const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131";
    expect(isAppleMobile(device(iphone, "iPhone", 5))).toBe(true);
    expect(isAppleMobile(device(ipad, "iPad", 5))).toBe(true);
    expect(isAppleMobile(device(mac, "MacIntel", 5))).toBe(true); // iPadOS desktop mode
    expect(isAppleMobile(device(mac, "MacIntel", 0))).toBe(false);
    expect(isAppleMobile(device(android, "Linux armv8l", 5))).toBe(false);
  });

  it("remembers the user's request only after a tap, and forgets it", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    const optIn = webGpuOptIn(storage);
    expect(optIn.asked()).toBe(false);
    optIn.ask();
    expect(webGpuOptIn(storage).asked()).toBe(true);
    optIn.forget();
    expect(optIn.asked()).toBe(false);
  });
});

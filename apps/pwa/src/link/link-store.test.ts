import { describe, expect, it } from "vitest";
import {
  cleanLabel,
  clearLink,
  defaultDeviceLabel,
  type KeyValueStore,
  loadLink,
  type StoredLink,
  saveLink,
} from "./link-store";

function memory(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const LINK: StoredLink = {
  v: 1,
  secret: `${"B".repeat(42)}A`,
  deviceId: "d".repeat(22),
  label: "iPhone",
  pairedAt: 1_000,
  devices: [],
};

describe("link storage", () => {
  it("saves, loads and clears", () => {
    const store = memory();
    expect(loadLink(store)).toBeNull();
    expect(saveLink(LINK, store)).toBe(true);
    expect(loadLink(store)).toEqual(LINK);
    clearLink(store);
    expect(loadLink(store)).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("treats anything invalid as not linked and removes it", () => {
    for (const raw of [
      "{",
      "null",
      JSON.stringify({ ...LINK, v: 2 }),
      JSON.stringify({ ...LINK, extra: 1 }),
      JSON.stringify({ ...LINK, secret: "x" }),
    ]) {
      const store = memory();
      store.setItem("lumiglot.link", raw);
      expect(loadLink(store)).toBeNull();
      expect(store.data.has("lumiglot.link")).toBe(false);
    }
  });

  it("refuses to save an invalid link and keeps the 8 most recent devices", () => {
    const store = memory();
    expect(saveLink({ ...LINK, label: "" }, store)).toBe(false);
    const devices = Array.from({ length: 10 }, (_, i) => ({
      id: `${i}`.padStart(22, "x"),
      label: `d${i}`,
      lastSeen: i,
    }));
    expect(saveLink({ ...LINK, devices }, store)).toBe(true);
    expect(loadLink(store)?.devices.map((d) => d.label)).toEqual([
      "d9",
      "d8",
      "d7",
      "d6",
      "d5",
      "d4",
      "d3",
      "d2",
    ]);
  });

  it("copes with blocked storage", () => {
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadLink(blocked)).toBeNull();
    expect(saveLink(LINK, blocked)).toBe(false);
    expect(loadLink(null)).toBeNull();
  });
});

describe("device labels", () => {
  it("cleans what the user types", () => {
    expect(cleanLabel("  Mi   iPad \n")).toBe("Mi iPad");
    expect(cleanLabel("   ")).toBeNull();
    expect(cleanLabel("é".repeat(50))).toHaveLength(40);
  });

  it("guesses a first name from the browser", () => {
    const ua = (s: string) => `Mozilla/5.0 (${s}) AppleWebKit/605.1.15`;
    expect(defaultDeviceLabel(ua("iPhone; CPU iPhone OS 18_0 like Mac OS X"), 5)).toBe("iPhone");
    expect(defaultDeviceLabel(ua("Macintosh; Intel Mac OS X 10_15_7"), 5)).toBe("iPad");
    expect(defaultDeviceLabel(ua("Macintosh; Intel Mac OS X 10_15_7"), 0)).toBe("Mac");
    expect(defaultDeviceLabel(`${ua("Linux; Android 14; Pixel 8")} Mobile`, 5)).toBe(
      "Android phone",
    );
    expect(defaultDeviceLabel(ua("Windows NT 10.0; Win64; x64"), 0)).toBe("Windows PC");
    expect(defaultDeviceLabel("curl", 0)).toBe("Browser");
  });
});

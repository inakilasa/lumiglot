import { describe, expect, it } from "vitest";
import { ProtectedWatch } from "./protected";

function fakeDoc(media: Array<{ mediaKeys: unknown }>) {
  const listeners: Array<() => void> = [];
  const doc = {
    addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
    removeEventListener: () => undefined,
    querySelectorAll: () => media,
  };
  return {
    doc: doc as unknown as Document,
    fire: () => {
      for (const l of listeners) l();
    },
  };
}

describe("ProtectedWatch", () => {
  it("is protected when any media element of the page has media keys, not only the one we read", () => {
    const plain = { mediaKeys: null } as unknown as HTMLVideoElement;
    expect(new ProtectedWatch(fakeDoc([plain]).doc).isProtected(plain)).toBe(false);
    const other = { mediaKeys: {} };
    expect(new ProtectedWatch(fakeDoc([plain, other]).doc).isProtected(plain)).toBe(true);
  });

  it("is protected after an encrypted event", () => {
    const { doc, fire } = fakeDoc([]);
    const watch = new ProtectedWatch(doc);
    expect(watch.isProtected(null)).toBe(false);
    fire();
    expect(watch.isProtected(null)).toBe(true);
  });
});

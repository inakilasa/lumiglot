import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { EXTENSION_ID, EXTENSION_PUBLIC_KEY } from "./extension-key";

/** Chrome's rule: the first 128 bits of SHA-256(public key, DER), each hex digit 0-f written a-p. */
function idOf(base64Key: string): string {
  const hex = createHash("sha256").update(Buffer.from(base64Key, "base64")).digest("hex");
  return [...hex.slice(0, 32)]
    .map((c) => String.fromCharCode(97 + Number.parseInt(c, 16)))
    .join("");
}

describe("extension key", () => {
  it("gives the id the relay allows", () => {
    expect(idOf(EXTENSION_PUBLIC_KEY)).toBe(EXTENSION_ID);
  });

  it("is a public key only", () => {
    expect(EXTENSION_PUBLIC_KEY).not.toMatch(/PRIVATE/);
    expect(Buffer.from(EXTENSION_PUBLIC_KEY, "base64").length).toBeLessThan(400);
  });
});

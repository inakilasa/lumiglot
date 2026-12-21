import { describe, expect, it } from "vitest";
import { tokenExpiry } from "./jwt";

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const jwt = (payload: unknown) => `${b64url({ alg: "HS256" })}.${b64url(payload)}.sig`;

describe("tokenExpiry", () => {
  it("reads exp (seconds) as milliseconds", () => {
    expect(tokenExpiry(jwt({ exp: 1_800_000_000 }))).toBe(1_800_000_000_000);
  });
  it("returns undefined for anything that is not a JWT with a valid exp", () => {
    for (const bad of [
      "",
      "abc",
      "a.b.c",
      jwt({}),
      jwt({ exp: "soon" }),
      jwt({ exp: -5 }),
      `x.${"A".repeat(5000)}.y`,
    ]) {
      expect(tokenExpiry(bad), bad.slice(0, 20)).toBeUndefined();
    }
  });
});

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fromBase64Url, toBase64Url } from "./base64url.js";
import { decodeMessage, encodeMessage } from "./codec.js";
import { parseFrame } from "./frame.js";
import { PROTOCOL_VERSION } from "./limits.js";

const id = "AAAAAAAAAAAAAAAAAAAAAA";

describe("base64url", () => {
  it("round-trips any bytes and rejects foreign characters", async () => {
    await fc.assert(
      fc.property(fc.uint8Array({ maxLength: 80 }), (bytes) => {
        expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
      }),
    );
    expect(fromBase64Url("ab+c")).toBeNull();
    expect(fromBase64Url("abcde")).toBeNull();
    expect(fromBase64Url("AQ")).toEqual(new Uint8Array([1]));
    expect(fromBase64Url("AF")).toBeNull();
  });
});

describe("message codec (everything received is untrusted)", () => {
  it("round-trips a valid message", () => {
    const message = { t: "ping", id, to: id, t0: 12.5 } as const;
    expect(decodeMessage(encodeMessage(message))).toEqual({ ok: true, message });
  });

  it("rejects newer, older or missing versions with a clear reason", () => {
    const base = { t: "bye" };
    expect(decodeMessage(JSON.stringify({ v: PROTOCOL_VERSION + 1, ...base }))).toEqual({
      ok: false,
      error: "newer-version",
    });
    expect(decodeMessage(JSON.stringify({ v: 0, ...base })).ok).toBe(false);
    expect(decodeMessage(JSON.stringify(base))).toEqual({ ok: false, error: "no-version" });
  });

  it("rejects unknown types, extra keys and out-of-range values", () => {
    expect(decodeMessage('{"v":1,"t":"teleport"}')).toEqual({ ok: false, error: "unknown-type" });
    expect(decodeMessage('{"v":1,"t":"bye","x":1}')).toEqual({ ok: false, error: "invalid" });
    const huge = { v: 1, t: "ping", id, to: id, t0: 1e300 };
    expect(decodeMessage(JSON.stringify(huge)).ok).toBe(false);
    expect(decodeMessage('{"v":1,"t":"bye","__proto__":{"x":1}}').ok).toBe(false);
  });

  it("never throws on arbitrary input", async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(() => decodeMessage(text)).not.toThrow();
        expect(() => parseFrame(text)).not.toThrow();
      }),
    );
  });

  it("refuses oversized messages on both sides", () => {
    const cue = { s: 0, e: 1, text: "é".repeat(1_000) };
    const message = {
      t: "cues",
      track: "x",
      part: 0,
      parts: 1,
      cues: Array(40).fill(cue),
    } as const;
    expect(() => encodeMessage(message)).toThrow(RangeError);
    expect(decodeMessage(" ".repeat(50_000))).toEqual({ ok: false, error: "too-large" });
  });

  it("frames: version checked, header shape strict", () => {
    const frame = { v: 1, from: id, s: id, n: 0, c: "A".repeat(30) };
    expect(parseFrame(JSON.stringify(frame)).ok).toBe(true);
    expect(parseFrame(JSON.stringify({ ...frame, v: 2 }))).toEqual({
      ok: false,
      error: "newer-version",
    });
    expect(parseFrame(JSON.stringify({ ...frame, room: "x" })).ok).toBe(false);
    expect(parseFrame(JSON.stringify({ ...frame, n: -1 })).ok).toBe(false);
  });
});

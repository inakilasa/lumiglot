import { describe, expect, it } from "vitest";
import { toBase64Url } from "./base64url.js";
import { deriveRoomKeys, newRoomSecret, nonceFor, parseRoomSecret } from "./crypto.js";
import { SecureChannel } from "./secure-channel.js";
import { seededBytes } from "./testing/sim-device.js";

const random = seededBytes(42);
const ids = () => toBase64Url(random(16));

async function pair(secret = random(32)) {
  const keys = await deriveRoomKeys(secret);
  const a = new SecureChannel(keys, ids(), ids());
  const b = new SecureChannel(keys, ids(), ids());
  return { keys, a, b, secret };
}

describe("room keys", () => {
  it("room id is stable for a secret, differs between secrets and is not the secret", async () => {
    const secret = random(32);
    const one = await deriveRoomKeys(secret);
    const two = await deriveRoomKeys(secret);
    const other = await deriveRoomKeys(random(32));
    expect(one.roomId).toBe(two.roomId);
    expect(one.roomId).not.toBe(other.roomId);
    expect(one.roomId).not.toContain(toBase64Url(secret).slice(0, 8));
    expect(one.roomId).toHaveLength(22);
  });

  it("secrets are 32 random bytes; anything else is refused", async () => {
    const secret = newRoomSecret();
    expect(parseRoomSecret(secret)).toHaveLength(32);
    expect(parseRoomSecret(secret.slice(1))).toBeNull();
    expect(parseRoomSecret("1234-5678")).toBeNull();
    await expect(deriveRoomKeys(new Uint8Array(16))).rejects.toThrow(RangeError);
  });

  it("nonces are the sequence number and never repeat inside a session", () => {
    const seen = new Set<string>();
    for (const n of [0, 1, 2, 255, 256, 2 ** 32, Number.MAX_SAFE_INTEGER]) {
      seen.add(toBase64Url(nonceFor(n)));
    }
    expect(seen.size).toBe(7);
    expect(() => nonceFor(-1)).toThrow(RangeError);
  });
});

describe("secure channel", () => {
  it("delivers a message, hides its content and accepts it once", async () => {
    const { a, b } = await pair();
    const frame = await a.seal({ t: "claim", term: 3 });
    expect(frame).not.toContain("claim");
    expect(await b.open(frame)).toMatchObject({ ok: true, message: { t: "claim", term: 3 } });
    expect(await b.open(frame)).toEqual({ ok: false, error: "replay" });
    expect(await a.open(frame)).toEqual({ ok: false, error: "own-frame" });
  });

  it("refuses frames from another room, tampered ciphertext or a moved header", async () => {
    const { a, b } = await pair();
    const stranger = await pair();
    const frame = await a.seal({ t: "bye" });
    expect(await stranger.b.open(frame)).toEqual({ ok: false, error: "bad-tag" });
    const parsed = JSON.parse(frame) as { c: string; n: number };
    const flipped = parsed.c.startsWith("A") ? `B${parsed.c.slice(1)}` : `A${parsed.c.slice(1)}`;
    expect(await b.open(JSON.stringify({ ...parsed, c: flipped }))).toEqual({
      ok: false,
      error: "bad-tag",
    });
    expect(await b.open(JSON.stringify({ ...parsed, n: parsed.n + 1 }))).toEqual({
      ok: false,
      error: "bad-tag",
    });
  });

  it("accepts reordered frames inside the window", async () => {
    const { a, b } = await pair();
    const frames = [];
    for (let i = 0; i < 5; i++) frames.push(await a.seal({ t: "claim", term: i }));
    for (const frame of frames.reverse()) expect((await b.open(frame)).ok).toBe(true);
  });

  it("forged sessions do not evict real ones", async () => {
    const { a, b } = await pair();
    const first = await a.seal({ t: "bye" });
    expect((await b.open(first)).ok).toBe(true);
    for (let i = 0; i < 40; i++) {
      const forged = { v: 1, from: ids(), s: ids(), n: 0, c: toBase64Url(random(40)) };
      expect((await b.open(JSON.stringify(forged))).ok).toBe(false);
    }
    expect(await b.open(first)).toEqual({ ok: false, error: "replay" });
  });

  it("a live session keeps its replay window however many other sessions authenticate", async () => {
    const keys = await deriveRoomKeys(random(32));
    const live = new SecureChannel(keys, ids(), ids());
    const receiver = new SecureChannel(
      keys,
      ids(),
      ids(),
      (d, s) => d === live.deviceId && s === live.sessionId,
    );
    const kept = await live.seal({ t: "bye" });
    expect((await receiver.open(kept)).ok).toBe(true);
    for (let i = 0; i < 40; i++) {
      const old = new SecureChannel(keys, ids(), ids());
      expect((await receiver.open(await old.seal({ t: "bye" }))).ok).toBe(true);
    }
    expect(await receiver.open(kept)).toEqual({ ok: false, error: "replay" });
  });
});

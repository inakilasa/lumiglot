import { createHash, createHmac, hkdfSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fromBase64Url, toBase64Url } from "../base64url.js";
import {
  commitment,
  derivePairingKeys,
  type EphemeralKey,
  webEphemeral,
  x25519Supported,
} from "./keys.js";

// RFC 7748 §6.1 test vectors.
const hex = (h: string) => Uint8Array.from(Buffer.from(h, "hex"));
const ALICE_PRIVATE = "77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a";
const ALICE_PUBLIC = hex("8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a");
const BOB_PRIVATE = "5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb";
const BOB_PUBLIC = hex("de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f");
const SHARED = "4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742";

/** A fixed X25519 key through WebCrypto (PKCS#8 wrapper of the raw private key). */
async function fixedKey(privateHex: string, publicKey: Uint8Array): Promise<EphemeralKey> {
  const pkcs8 = hex(`302e020100300506032b656e04220420${privateHex}`);
  const s = crypto.subtle;
  const priv = await s.importKey("pkcs8", pkcs8, { name: "X25519" }, false, ["deriveBits"]);
  return {
    publicKey,
    agree: async (peer) => {
      const pub = await s.importKey("raw", new Uint8Array(peer), { name: "X25519" }, true, []);
      return new Uint8Array(await s.deriveBits({ name: "X25519", public: pub }, priv, 256));
    },
  };
}

const ROOM = "AAAAAAAAAAAAAAAAAAAAAA";
const SHOWER = "c2hvd2VyLWlkLTAwMDAwMA";
const ENTERER = "ZW50ZXJlci1pZC0wMDAwMA";

/** The same derivation written again with node:crypto, from the ADR's description. */
function independent(commit: string) {
  const field = (b: Buffer) => Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]);
  const s = (text: string) => field(Buffer.from(text, "utf8"));
  const transcript = Buffer.concat([
    s("lumiglot-pair/1 transcript"),
    s(ROOM),
    s("shower"),
    s(SHOWER),
    s("enterer"),
    s(ENTERER),
    s(commit),
    field(Buffer.from(ALICE_PUBLIC)),
    field(Buffer.from(BOB_PUBLIC)),
  ]);
  const salt = createHash("sha256").update(transcript).digest();
  const okm = (info: string, n: number) =>
    Buffer.from(hkdfSync("sha256", hex(SHARED), salt, `lumiglot-pair/1 ${info}`, n));
  const digits = (okm("digits", 8).readBigUInt64BE(0) % 1_000_000n).toString().padStart(6, "0");
  const mac = createHmac("sha256", okm("mac", 32))
    .update("lumiglot-pair/1 confirm shower")
    .digest();
  return { digits, mac: toBase64Url(mac) };
}

describe("pairing key derivation", () => {
  it("X25519 matches RFC 7748 through WebCrypto", async () => {
    const alice = await fixedKey(ALICE_PRIVATE, ALICE_PUBLIC);
    expect(Buffer.from((await alice.agree(BOB_PUBLIC)) ?? []).toString("hex")).toBe(SHARED);
    const bob = await fixedKey(BOB_PRIVATE, BOB_PUBLIC);
    expect(Buffer.from((await bob.agree(ALICE_PUBLIC)) ?? []).toString("hex")).toBe(SHARED);
    expect(await x25519Supported()).toBe(true);
  });

  it("known answer: commitment, digits and MAC (independent node:crypto version agrees)", async () => {
    const commit = await commitment(ROOM, SHOWER, ALICE_PUBLIC);
    const field = (b: Buffer) => Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]);
    const expectedCommit = createHash("sha256")
      .update(
        Buffer.concat([
          field(Buffer.from("lumiglot-pair/1 commit")),
          field(Buffer.from(ROOM)),
          field(Buffer.from(SHOWER)),
          field(Buffer.from(ALICE_PUBLIC)),
        ]),
      )
      .digest();
    expect(fromBase64Url(commit)).toEqual(new Uint8Array(expectedCommit));
    const keys = await derivePairingKeys(hex(SHARED), {
      room: ROOM,
      showerId: SHOWER,
      entererId: ENTERER,
      commit,
      showerKey: ALICE_PUBLIC,
      entererKey: BOB_PUBLIC,
    });
    const want = independent(commit);
    expect(keys?.digits).toBe(want.digits);
    expect(await keys?.mac("confirm shower")).toBe(want.mac);
    expect(keys?.digits).toBe("064579");
  });

  it("every transcript field changes the digits; roles are not interchangeable", async () => {
    const base = {
      room: ROOM,
      showerId: SHOWER,
      entererId: ENTERER,
      commit: toBase64Url(new Uint8Array(32)),
      showerKey: ALICE_PUBLIC,
      entererKey: BOB_PUBLIC,
    };
    const digits = async (t: typeof base) => (await derivePairingKeys(hex(SHARED), t))?.digits;
    const reference = await digits(base);
    const variants = [
      { ...base, room: "BAAAAAAAAAAAAAAAAAAAAA" },
      { ...base, showerId: ENTERER, entererId: SHOWER },
      { ...base, commit: toBase64Url(new Uint8Array(32).fill(1)) },
      { ...base, showerKey: BOB_PUBLIC, entererKey: ALICE_PUBLIC },
    ];
    for (const variant of variants) expect(await digits(variant)).not.toBe(reference);
    const keys = await derivePairingKeys(hex(SHARED), base);
    const mac = await keys?.mac("confirm shower");
    expect(await keys?.verify("confirm enterer", mac ?? "")).toBe(false);
    expect(await keys?.verify("confirm shower", mac ?? "")).toBe(true);
  });

  it("refuses an all-zero secret, equal keys or equal ids", async () => {
    const t = {
      room: ROOM,
      showerId: SHOWER,
      entererId: ENTERER,
      commit: "x",
      showerKey: ALICE_PUBLIC,
      entererKey: BOB_PUBLIC,
    };
    expect(await derivePairingKeys(new Uint8Array(32), t)).toBeNull();
    expect(await derivePairingKeys(hex(SHARED), { ...t, entererKey: ALICE_PUBLIC })).toBeNull();
    expect(await derivePairingKeys(hex(SHARED), { ...t, entererId: SHOWER })).toBeNull();
    const real = await webEphemeral();
    expect(await real.agree(new Uint8Array(32))).toBeNull();
  });

  it("the sealed secret opens only with the same keys and unchanged", async () => {
    const t = {
      room: ROOM,
      showerId: SHOWER,
      entererId: ENTERER,
      commit: "c",
      showerKey: ALICE_PUBLIC,
      entererKey: BOB_PUBLIC,
    };
    const keys = await derivePairingKeys(hex(SHARED), t);
    const other = await derivePairingKeys(hex(SHARED), { ...t, commit: "d" });
    const secret = new Uint8Array(32).fill(9);
    const box = (await keys?.seal(secret)) ?? "";
    expect(box).toHaveLength(64);
    expect(await keys?.open(box)).toEqual(secret);
    expect(await other?.open(box)).toBeNull();
    const flipped = (box[0] === "A" ? "B" : "A") + box.slice(1);
    expect(await keys?.open(flipped)).toBeNull();
  });
});

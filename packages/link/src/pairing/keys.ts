import { fromBase64Url, toBase64Url } from "../base64url.js";

/**
 * Key agreement of a code pairing (M7c-T4b, ADR-0009). WebCrypto only: X25519 for the
 * ephemeral agreement, SHA-256 for the commitment and transcript, HKDF-SHA-256 for every key,
 * HMAC-SHA-256 for confirmations, AES-256-GCM for the room secret. No group arithmetic here.
 */
const LABEL = "lumiglot-pair/1 ";
const utf8 = new TextEncoder();
const subtle = (): SubtleCrypto => globalThis.crypto.subtle;

/** One ephemeral X25519 key pair; the private half never leaves the object. */
export interface EphemeralKey {
  readonly publicKey: Uint8Array;
  /** Raw shared secret with a peer's public key, or null if the key is unusable. */
  agree(peer: Uint8Array): Promise<Uint8Array | null>;
}
export type EphemeralFactory = () => Promise<EphemeralKey>;

export const webEphemeral: EphemeralFactory = async () => {
  const pair: unknown = await subtle().generateKey({ name: "X25519" }, false, ["deriveBits"]);
  if (!isKeyPair(pair)) throw new TypeError("X25519 gave no key pair");
  const publicKey = new Uint8Array(await subtle().exportKey("raw", pair.publicKey));
  return {
    publicKey,
    agree: async (peer) => {
      try {
        const peerKey = await subtle().importKey("raw", copy(peer), { name: "X25519" }, true, []);
        const bits = await subtle().deriveBits(
          { name: "X25519", public: peerKey },
          pair.privateKey,
          256,
        );
        return new Uint8Array(bits);
      } catch {
        return null; // small-order point, wrong length…: the browser refuses it
      }
    },
  };
};

function isKeyPair(value: unknown): value is { publicKey: CryptoKey; privateKey: CryptoKey } {
  return (
    typeof value === "object" && value !== null && "publicKey" in value && "privateKey" in value
  );
}

let support: Promise<boolean> | null = null;
/** Really tries X25519 (generate, export, agree): some browsers list it and then fail. */
export function x25519Supported(): Promise<boolean> {
  support ??= (async () => {
    try {
      const a = await webEphemeral();
      const b = await webEphemeral();
      const shared = await a.agree(b.publicKey);
      return a.publicKey.length === 32 && shared !== null && shared.length === 32;
    } catch {
      return false;
    }
  })();
  return support;
}

/** Field list → bytes with a 2-byte length before each field (no two lists encode alike). */
function fields(...parts: Array<string | Uint8Array>): Uint8Array<ArrayBuffer> {
  const bytes = parts.map((part) => (typeof part === "string" ? utf8.encode(part) : part));
  const out = new Uint8Array(bytes.reduce((sum, b) => sum + 2 + b.length, 0));
  let at = 0;
  for (const b of bytes) {
    out[at] = b.length >> 8;
    out[at + 1] = b.length & 0xff;
    out.set(b, at + 2);
    at += 2 + b.length;
  }
  return out;
}

async function sha256(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  return new Uint8Array(await subtle().digest("SHA-256", data));
}

/** What the shower commits to before it sees the enterer's key. */
export async function commitment(room: string, showerId: string, pk: Uint8Array) {
  return toBase64Url(await sha256(fields(`${LABEL}commit`, room, showerId, pk)));
}

export interface Transcript {
  room: string;
  showerId: string;
  entererId: string;
  commit: string;
  showerKey: Uint8Array;
  entererKey: Uint8Array;
}

export interface PairingKeys {
  /** Six digits both users compare. */
  readonly digits: string;
  mac(purpose: MacPurpose): Promise<string>;
  verify(purpose: MacPurpose, mac: string): Promise<boolean>;
  seal(secret: Uint8Array): Promise<string>;
  open(box: string): Promise<Uint8Array | null>;
}
export type MacPurpose = "confirm shower" | "confirm enterer" | "done enterer";

const BOX_IV = new Uint8Array(12); // the box key seals exactly one plaintext
const BOX_AAD = utf8.encode(`${LABEL}secret`);

/**
 * Shared secret + transcript → digits and keys. HKDF salt = SHA-256 of the whole transcript
 * (version, roles, ids, commitment, both keys), so any change on the way gives other digits.
 * An all-zero shared secret (small-order key) is refused here too, whatever the browser did.
 */
export async function derivePairingKeys(
  shared: Uint8Array,
  t: Transcript,
): Promise<PairingKeys | null> {
  if (shared.length !== 32 || shared.every((b) => b === 0)) return null;
  if (sameBytes(t.showerKey, t.entererKey) || t.showerId === t.entererId) return null;
  const salt = await sha256(
    fields(
      `${LABEL}transcript`,
      t.room,
      "shower",
      t.showerId,
      "enterer",
      t.entererId,
      t.commit,
      t.showerKey,
      t.entererKey,
    ),
  );
  const ikm = await subtle().importKey("raw", copy(shared), "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
  const hkdf = (purpose: string) => ({
    name: "HKDF",
    hash: "SHA-256",
    salt: copy(salt),
    info: utf8.encode(LABEL + purpose),
  });
  const digitBits = new Uint8Array(await subtle().deriveBits(hkdf("digits"), ikm, 64));
  const macKey = await subtle().deriveKey(
    hkdf("mac"),
    ikm,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign", "verify"],
  );
  const boxKey = await subtle().deriveKey(
    hkdf("box"),
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return keysFrom(sixDigits(digitBits), macKey, boxKey);
}

function keysFrom(digits: string, macKey: CryptoKey, boxKey: CryptoKey): PairingKeys {
  const label = (purpose: MacPurpose) => utf8.encode(LABEL + purpose);
  return {
    digits,
    mac: async (purpose) =>
      toBase64Url(new Uint8Array(await subtle().sign("HMAC", macKey, label(purpose)))),
    verify: async (purpose, mac) => {
      const bytes = fromBase64Url(mac);
      if (bytes?.length !== 32) return false;
      return subtle().verify("HMAC", macKey, copy(bytes), label(purpose));
    },
    seal: async (secret) => {
      const params = { name: "AES-GCM", iv: BOX_IV, additionalData: BOX_AAD };
      return toBase64Url(new Uint8Array(await subtle().encrypt(params, boxKey, copy(secret))));
    },
    open: async (box) => {
      const bytes = fromBase64Url(box);
      if (bytes?.length !== 48) return null;
      try {
        const params = { name: "AES-GCM", iv: BOX_IV, additionalData: BOX_AAD };
        return new Uint8Array(await subtle().decrypt(params, boxKey, copy(bytes)));
      } catch {
        return null;
      }
    },
  };
}

/** 64 bits → 000000…999999 (modulo bias below 1e-13). */
function sixDigits(bits: Uint8Array): string {
  const n = new DataView(bits.buffer, bits.byteOffset, 8).getBigUint64(0);
  return (n % 1_000_000n).toString().padStart(6, "0");
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

function copy(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}

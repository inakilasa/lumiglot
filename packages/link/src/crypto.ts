import { fromBase64Url, toBase64Url } from "./base64url.js";

/**
 * Room keys, WebCrypto only (HKDF-SHA-256 + AES-256-GCM). No home-made primitives.
 * The pairing secret (32 random bytes) never leaves the paired devices: links carry it in the
 * URL fragment, which browsers do not send to servers. The relay sees only the room id, an
 * HKDF output from which the secret cannot be recovered.
 */
export const SECRET_BYTES = 32;
const ROOM_ID_BYTES = 16;
const INFO_ROOM = "lumiglot-link/1 room-id";
const INFO_SEND = "lumiglot-link/1 send ";

const utf8 = new TextEncoder();
const subtle = (): SubtleCrypto => globalThis.crypto.subtle;

export type RandomBytes = (length: number) => Uint8Array;
export const webRandom: RandomBytes = (length) =>
  globalThis.crypto.getRandomValues(new Uint8Array(length));

/** 16 random bytes as base64url: device, session, challenge and command ids. */
export const randomId = (random: RandomBytes = webRandom): string => toBase64Url(random(16));

export function newRoomSecret(random: RandomBytes = webRandom): string {
  return toBase64Url(random(SECRET_BYTES));
}

/** 32 secret bytes (e.g. received in a code pairing) in the form links and storage use. */
export function roomSecretText(secret: Uint8Array): string {
  if (secret.length !== SECRET_BYTES) throw new RangeError("room secret must be 32 bytes");
  return toBase64Url(secret);
}

/** The secret as typed or scanned: exactly 32 bytes of base64url, otherwise null. */
export function parseRoomSecret(text: string): Uint8Array | null {
  const bytes = fromBase64Url(text.trim());
  return bytes?.length === SECRET_BYTES ? bytes : null;
}

export interface RoomKeys {
  /** Public name of the room on the relay. Reveals nothing about the secret. */
  readonly roomId: string;
  /** Sending key of one sender session (derived on demand, cached by the caller). */
  sessionKey(deviceId: string, sessionId: string): Promise<CryptoKey>;
}

export async function deriveRoomKeys(secret: Uint8Array): Promise<RoomKeys> {
  if (secret.length !== SECRET_BYTES) throw new RangeError("room secret must be 32 bytes");
  const base = await subtle().importKey("raw", copy(secret), "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
  const idBits = await subtle().deriveBits(
    hkdf(new Uint8Array(0), INFO_ROOM),
    base,
    ROOM_ID_BYTES * 8,
  );
  return {
    roomId: toBase64Url(new Uint8Array(idBits)),
    sessionKey: (deviceId, sessionId) => {
      const salt = fromBase64Url(sessionId);
      if (salt?.length !== 16) return Promise.reject(new RangeError("bad session id"));
      return subtle().deriveKey(
        hkdf(salt, INFO_SEND + deviceId),
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
    },
  };
}

/**
 * 96-bit nonce = 4 zero bytes + the 64-bit sequence number. Unique because every sender session
 * has its own key (fresh random session id as HKDF salt) and its sequence only goes up.
 */
export function nonceFor(seq: number): Uint8Array<ArrayBuffer> {
  if (!Number.isSafeInteger(seq) || seq < 0) throw new RangeError("bad sequence number");
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setBigUint64(4, BigInt(seq));
  return nonce;
}

export async function seal(
  key: CryptoKey,
  seq: number,
  aad: string,
  plaintext: string,
): Promise<Uint8Array> {
  const params = { name: "AES-GCM", iv: nonceFor(seq), additionalData: utf8.encode(aad) };
  return new Uint8Array(await subtle().encrypt(params, key, utf8.encode(plaintext)));
}

/** Null when the tag does not verify (wrong key, tampered, or header changed). */
export async function open(
  key: CryptoKey,
  seq: number,
  aad: string,
  ciphertext: Uint8Array,
): Promise<string | null> {
  try {
    const params = { name: "AES-GCM", iv: nonceFor(seq), additionalData: utf8.encode(aad) };
    const plain = await subtle().decrypt(params, key, copy(ciphertext));
    return new TextDecoder("utf-8", { fatal: true }).decode(plain);
  } catch {
    return null;
  }
}

function hkdf(salt: Uint8Array, info: string) {
  return { name: "HKDF", hash: "SHA-256", salt: copy(salt), info: utf8.encode(info) };
}

function copy(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}

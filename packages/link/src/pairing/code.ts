import { toBase64Url } from "../base64url.js";
import { type RandomBytes, webRandom } from "../crypto.js";

/**
 * Short pairing code (M7c-T4b, ADR-0009 addendum). It is NOT a key: it only names a
 * rendezvous room on the relay for two minutes. Nine random digits and a Luhn check digit,
 * so a typo is caught before anything goes to the network. Digits only: the iPhone number
 * pad, no ambiguous letters, easy to read aloud.
 */
export const CODE_RANDOM_DIGITS = 9;
export const CODE_LENGTH = CODE_RANDOM_DIGITS + 1;
const INFO_RENDEZVOUS = "lumiglot-pair/1 rendezvous";
const utf8 = new TextEncoder();

/** A new code from crypto randomness (rejection sampling: every digit is uniform). */
export function newPairingCode(random: RandomBytes = webRandom): string {
  let digits = "";
  while (digits.length < CODE_RANDOM_DIGITS) {
    for (const byte of random(16)) {
      if (byte < 250 && digits.length < CODE_RANDOM_DIGITS) digits += String(byte % 10);
    }
  }
  return digits + luhnDigit(digits);
}

/** "4821773050" → "482 177 3050" (how it is shown and read aloud). */
export function formatPairingCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3, 6)} ${code.slice(6)}`;
}

export type CodeError = "empty" | "not-digits" | "too-short" | "too-long" | "typo";
export type ParsedCode = { ok: true; code: string } | { ok: false; error: CodeError };

/** What the user typed or pasted: spaces, dashes and dots are ignored, full-width digits too. */
export function parsePairingCode(text: string): ParsedCode {
  const cleaned = text.normalize("NFKC").replace(/[\s\-‐-―.·]/g, "");
  if (cleaned === "") return { ok: false, error: "empty" };
  if (!/^[0-9]+$/.test(cleaned)) return { ok: false, error: "not-digits" };
  if (cleaned.length < CODE_LENGTH) return { ok: false, error: "too-short" };
  if (cleaned.length > CODE_LENGTH) return { ok: false, error: "too-long" };
  const body = cleaned.slice(0, CODE_RANDOM_DIGITS);
  if (luhnDigit(body) !== cleaned.slice(CODE_RANDOM_DIGITS)) return { ok: false, error: "typo" };
  return { ok: true, code: cleaned };
}

/**
 * Relay room of the rendezvous: HKDF-SHA-256(code, info "lumiglot-pair/1 rendezvous"),
 * 16 bytes, the same shape as a link room id (the relay cannot tell them apart) but never
 * equal to one (different input and info).
 */
export async function rendezvousRoomId(code: string): Promise<string> {
  const subtle = globalThis.crypto.subtle;
  const base = await subtle.importKey("raw", utf8.encode(code), "HKDF", false, ["deriveBits"]);
  const params = {
    name: "HKDF",
    hash: "SHA-256",
    salt: new Uint8Array(0),
    info: utf8.encode(INFO_RENDEZVOUS),
  };
  return toBase64Url(new Uint8Array(await subtle.deriveBits(params, base, 128)));
}

/** Luhn check digit of `digits` (catches every single-digit error and most swaps). */
export function luhnDigit(digits: string): string {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

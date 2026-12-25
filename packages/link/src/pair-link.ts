import { parseRoomSecret } from "./crypto.js";
/** A pairing link's fragment: `#link=1&k=<secret>&c=<check>` (ADR-0009 §5, M7c-T4). */
export const PAIR_FRAGMENT_PREFIX = "#link=";

export type PairLinkError = "empty" | "not-a-link" | "bad-secret" | "altered";
export type PairLinkParse = { ok: true; secret: string } | { ok: false; error: PairLinkError };

const CHECK_CHARS = 6;
const CHECK_INFO = "lumiglot-link/1 check ";
const SECRET = /^[A-Za-z0-9_-]{43}$/;

/**
 * Short check of the secret (36 bits of SHA-256) so a link that was cut, mistyped or altered
 * is refused with a clear message instead of silently joining an empty room. Not a MAC: it
 * only catches accidents.
 */
async function checkOf(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(CHECK_INFO + secret),
  );
  const bytes = new Uint8Array(digest).slice(0, 6);
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .slice(0, CHECK_CHARS);
}

/** `<app url>#link=1&k=<secret>&c=<check>`: the secret lives only in the fragment. */
export async function buildPairLink(appUrl: string, secret: string): Promise<string> {
  if (parseRoomSecret(secret) === null) throw new RangeError("bad room secret");
  const base = new URL(appUrl);
  base.hash = "";
  return `${base.href}${PAIR_FRAGMENT_PREFIX}1&k=${secret}&c=${await checkOf(secret)}`;
}

/**
 * A link as scanned, pasted or opened: a whole URL or just its fragment. Any app address is
 * accepted (the secret is what matters); only version 1 links with a matching check pass.
 */
export async function parsePairText(text: string): Promise<PairLinkParse> {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, error: "empty" };
  const at = trimmed.indexOf(PAIR_FRAGMENT_PREFIX);
  if (at < 0 || trimmed.length > 2_048) return { ok: false, error: "not-a-link" };
  const params = new URLSearchParams(trimmed.slice(at + 1));
  const secret = params.get("k");
  const check = params.get("c");
  if (params.get("link") !== "1") return { ok: false, error: "not-a-link" };
  if (secret === null || !SECRET.test(secret) || parseRoomSecret(secret) === null) {
    return { ok: false, error: "bad-secret" };
  }
  if (check !== (await checkOf(secret))) return { ok: false, error: "altered" };
  return { ok: true, secret };
}

// Reads the `exp` claim of the OpenSubtitles login token. No signature check: the token is only
// ever sent back to OpenSubtitles, this just avoids sending one that is known to be expired.
import { z } from "zod";

const MAX_TOKEN_CHARS = 4096;
const claims = z.object({ exp: z.number().int().positive() });

/** Expiry as epoch milliseconds, or undefined when the token has no readable `exp`. */
export function tokenExpiry(token: string): number | undefined {
  if (token.length > MAX_TOKEN_CHARS) return undefined;
  const payload = token.split(".")[1];
  if (payload === undefined || !/^[A-Za-z0-9_-]+$/.test(payload)) return undefined;
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = new TextDecoder().decode(
      Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)),
    );
    const parsed = claims.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export function isExpired(token: string, now: number = Date.now()): boolean {
  const expiry = tokenExpiry(token);
  return expiry !== undefined && expiry <= now;
}

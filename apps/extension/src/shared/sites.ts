// A "site" is an origin. Only http(s) pages can be turned on; the pattern is exactly that origin.

export function siteOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/** Match pattern for the origin. Ports are not part of a match pattern: `http://localhost:8080` becomes `http://localhost/*`. */
export function originPattern(origin: string): string {
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}

/** The popup writes this before it asks for the permission: the browser's prompt can close the popup, and the background then finishes the job. */
export const PENDING_PREFIX = "pending:";
export const pendingKey = (origin: string) => `${PENDING_PREFIX}${origin}`;
/** A request nobody answered in this long is forgotten. */
export const PENDING_MAX_AGE_MS = 60_000;

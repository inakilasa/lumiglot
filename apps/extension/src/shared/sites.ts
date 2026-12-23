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

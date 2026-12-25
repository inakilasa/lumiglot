// A "site" is an origin. Only http(s) pages can be turned on; the pattern is exactly that origin.

/**
 * Services whose terms leave a real doubt about an extension like this one, or could not be read
 * (docs/adr/0012 Netflix; docs/adr/0015 the others). One list, one code path: the maintainer can
 * take a service off it only with a new ADR.
 */
const REFUSED_DOMAINS = [
  "netflix.com",
  "primevideo.com",
  "disneyplus.com",
  "hbomax.com",
  "max.com",
  "filmin.es",
  "filmin.com",
];

/** Prime Video also lives inside Amazon's shop sites: refused there by path, the shop itself is not. */
const AMAZON_HOST = /^(www\.)?amazon\.[a-z]{2,3}(\.[a-z]{2})?$/;
const AMAZON_VIDEO_PATH =
  /^\/(gp\/video|-\/[a-z]{2}\/gp\/video|Prime-Video|gp\/prime-video)(\/|$)/i;

function webUrl(url: string | undefined): URL | null {
  if (!url || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed : null;
}

const isRefused = (parsed: URL): boolean => {
  const host = parsed.hostname.replace(/\.$/, "");
  if (AMAZON_HOST.test(host) && AMAZON_VIDEO_PATH.test(parsed.pathname)) return true;
  return REFUSED_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
};

/** The extension never runs on this page, even if the user asks: the popup says why. */
export function isRefusedSite(url: string | undefined): boolean {
  const parsed = webUrl(url);
  return parsed !== null && isRefused(parsed);
}

/** null = not a site that can be turned on. Every way in (popup, messages, page script) goes through here. */
export function siteOrigin(url: string | undefined): string | null {
  const parsed = webUrl(url);
  return parsed === null || isRefused(parsed) ? null : parsed.origin;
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

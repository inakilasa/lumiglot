// The film catalog without a key per person (ADR-0020): read-only TMDB addresses, asked with the
// project's token, which is a Worker secret and never leaves this file's upstream request.
import type { RelayConfig } from "./config";
import { corsHeaders, errorResponse, readCapped } from "./http";

export const CATALOG_PREFIX = "/tmdb/3/";
const TMDB_API = "https://api.themoviedb.org/3/";
const TOKEN = /^[\x21-\x7e]{1,2048}$/;
const CACHE_SECONDS = 6 * 60 * 60;

const ID = "[1-9]\\d{0,9}";
const PATHS = [
  /^search\/(?:multi|movie|tv)$/,
  /^trending\/(?:all|movie|tv)\/week$/,
  /^discover\/(?:movie|tv)$/,
  new RegExp(`^(?:movie|tv)/${ID}$`),
  new RegExp(`^tv/${ID}/season/[1-9]\\d{0,3}$`),
];

const PARAMS: Readonly<Record<string, RegExp>> = {
  language: /^[a-z]{2}-[A-Z]{2}$/,
  page: /^[1-9]\d{0,2}$/,
  query: /^[^\p{Cc}]{1,200}$/u,
  include_adult: /^false$/,
  append_to_response: /^external_ids$/,
  sort_by: /^(?:popularity|vote_average)\.desc$/,
  "vote_count.gte": /^\d{1,6}$/,
  with_genres: /^\d{1,6}$/,
  with_original_language: /^[a-z]{2}$/,
};

/** The TMDB address for this request; null when it is not one of the app's own questions. */
export function catalogTarget(request: Request): string | null {
  const url = new URL(request.url);
  if (request.method !== "GET" || !url.pathname.startsWith(CATALOG_PREFIX)) return null;
  const path = url.pathname.slice(CATALOG_PREFIX.length);
  if (!PATHS.some((allowed) => allowed.test(path))) return null;
  // Sorted, so the same question is always the same address (and the same cache entry).
  const params = [...url.searchParams].sort(([a], [b]) => (a < b ? -1 : 1));
  const names = new Set(params.map(([name]) => name));
  const valid = params.every(([name, value]) =>
    Object.hasOwn(PARAMS, name) ? PARAMS[name]?.test(value) : false,
  );
  if (!valid || names.size !== params.length) return null;
  return `${TMDB_API}${path}?${new URLSearchParams(params)}`;
}

/** What the browser is told: the project's key failing is "no catalog here", never "your key". */
function publicStatus(status: number): number {
  if (status === 401 || status === 403) return 503;
  // 404 means "this relay has no such route" to the app; a title TMDB dropped is gone.
  if (status === 404) return 410;
  return status === 429 ? 429 : 502;
}

export type CatalogFetch = (url: string, init: RequestInit) => Promise<Response>;

export async function handleCatalog(
  target: string,
  token: string | undefined,
  config: RelayConfig,
  origin: string,
  fetchImpl: CatalogFetch,
): Promise<Response> {
  if (!token || !TOKEN.test(token)) return errorResponse(503, "catalog not configured", origin);
  const upstream = await fetchImpl(target, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "User-Agent": config.userAgent,
    },
    redirect: "manual",
    signal: AbortSignal.timeout(config.timeoutMs),
    // Answers are the same for everybody: Cloudflare may keep them, so TMDB is asked less.
    cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": CACHE_SECONDS, "300-599": 0 } },
  } as RequestInit);
  if (upstream.status !== 200) {
    await upstream.body?.cancel();
    return errorResponse(publicStatus(upstream.status), "catalog error", origin);
  }
  const body = await readCapped(upstream.body, config.maxResponseBytes);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders(origin),
    },
  });
}

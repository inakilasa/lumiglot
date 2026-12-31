// Stateless relay: OpenSubtitles with each user's own keys (ADR-0002) and the film catalog with the
// project's (ADR-0020). Logs nothing, stores nothing.
import { catalogTarget, handleCatalog } from "./catalog";
import type { RelayConfig } from "./config";
import { allowedOrigin, corsHeaders, errorResponse, readCapped, TooLargeError } from "./http";
import { resolveTarget, safeFileUrl, type Target } from "./routes";

export type UpstreamFetch = (url: string, init: RequestInit) => Promise<Response>;

const API_KEY = /^[\x21-\x7e]{1,128}$/;
const BEARER = /^Bearer [\x21-\x7e]{1,4096}$/;
const MAX_FILE_REDIRECTS = 2;
const PASSED_HEADERS = [
  "Retry-After",
  "X-RateLimit-Limit",
  "X-RateLimit-Remaining",
  "X-RateLimit-Reset",
];

class BadRequest extends Error {}
class BadUpstream extends Error {}

/** Credentials only ever go to the API host, never to download hosts. */
function credentialHeaders(request: Request, target: Target): Record<string, string> {
  if (target.kind !== "api") return {};
  const headers: Record<string, string> = {};
  const key = request.headers.get("Api-Key");
  const auth = request.headers.get("Authorization");
  if (key !== null) {
    if (!API_KEY.test(key)) throw new BadRequest("invalid Api-Key header");
    headers["Api-Key"] = key;
  }
  if (auth !== null) {
    if (!BEARER.test(auth)) throw new BadRequest("invalid Authorization header");
    headers.Authorization = auth;
  }
  return headers;
}

async function validatedBody(request: Request, target: Target, config: RelayConfig) {
  if (target.kind !== "api" || target.body === undefined) return undefined;
  const raw = new TextDecoder().decode(await readCapped(request.body, config.maxRequestBytes));
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new BadRequest("invalid JSON body");
  }
  const parsed = target.body.safeParse(json);
  if (!parsed.success) throw new BadRequest("unexpected body");
  return JSON.stringify(parsed.data);
}

async function upstreamInit(request: Request, target: Target, config: RelayConfig) {
  const signal = AbortSignal.timeout(config.timeoutMs);
  const headers: Record<string, string> = {
    "User-Agent": config.userAgent,
    // OpenSubtitles answers POST /download with 503 to a mixed Accept list (verified 2026-12-16).
    Accept: target.kind === "api" ? "application/json" : "*/*",
    ...credentialHeaders(request, target),
  };
  const body = await validatedBody(request, target, config);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const init: RequestInit = {
    method: target.method,
    headers,
    redirect: "manual",
    cache: "no-store",
    signal,
  };
  if (body !== undefined) init.body = body;
  return init;
}

const isRedirect = (status: number) => status >= 300 && status < 400;

/** Download links may hop to a CDN: follow a couple of redirects, re-checking each host. */
async function fetchFollowingFiles(target: Target, init: RequestInit, fetchImpl: UpstreamFetch) {
  let url = target.url;
  for (let hop = 0; ; hop++) {
    const response = await fetchImpl(url, init);
    if (!isRedirect(response.status)) return response;
    await response.body?.cancel();
    const next =
      target.kind === "file" && hop < MAX_FILE_REDIRECTS
        ? safeFileUrl(response.headers.get("Location") ?? "", url)
        : null;
    if (next === null) throw new BadUpstream("upstream redirect refused");
    url = next;
  }
}

function responseHeaders(
  upstream: Response,
  target: Target,
  origin: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type":
      target.kind === "file"
        ? "text/plain; charset=utf-8"
        : (upstream.headers.get("Content-Type") ?? "application/octet-stream"),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...corsHeaders(origin),
  };
  for (const name of PASSED_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  return headers;
}

async function forward(
  request: Request,
  target: Target,
  config: RelayConfig,
  origin: string,
  fetchImpl: UpstreamFetch,
) {
  const init = await upstreamInit(request, target, config);
  const upstream = await fetchFollowingFiles(target, init, fetchImpl);
  const body = await readCapped(upstream.body, config.maxResponseBytes);
  return new Response(body, {
    status: upstream.status,
    headers: responseHeaders(upstream, target, origin),
  });
}

function failure(error: unknown, origin: string): Response {
  if (error instanceof BadRequest) return errorResponse(400, error.message, origin);
  if (error instanceof BadUpstream) return errorResponse(502, error.message, origin);
  if (error instanceof TooLargeError) return errorResponse(413, "too large", origin);
  const timeout = error instanceof DOMException && error.name === "TimeoutError";
  return errorResponse(
    timeout ? 504 : 502,
    timeout ? "upstream timeout" : "upstream error",
    origin,
  );
}

export async function handleRelay(
  request: Request,
  config: RelayConfig,
  fetchImpl: UpstreamFetch,
  catalogToken?: string,
) {
  const origin = allowedOrigin(request, config);
  if (origin === null) return errorResponse(403, "origin not allowed", null);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  try {
    const catalog = catalogTarget(request);
    if (catalog !== null)
      return await handleCatalog(catalog, catalogToken, config, origin, fetchImpl);
    const target = resolveTarget(request);
    if (target === null) return errorResponse(404, "not found", origin);
    return await forward(request, target, config, origin, fetchImpl);
  } catch (error) {
    return failure(error, origin);
  }
}

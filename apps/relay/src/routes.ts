// Which requests the relay accepts, and where they go (ADR-0002).
import { z } from "zod";
import { FILE_HOST_SUFFIXES, OPENSUBTITLES_API } from "./config";

export const API_PREFIX = "/opensubtitles/api/v1/";
export const FILE_PATH = "/opensubtitles/file";
const MAX_QUERY_CHARS = 1024;

const downloadBody = z.strictObject({
  file_id: z.number().int().positive(),
  sub_format: z.enum(["srt", "webvtt"]).optional(),
  in_fps: z.number().positive().max(240).optional(),
  out_fps: z.number().positive().max(240).optional(),
  timeshift: z.number().min(-86_400).max(86_400).optional(),
});
const loginBody = z.strictObject({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(200),
});

interface ApiRoute {
  method: "GET" | "POST";
  path: string;
  body?: z.ZodType;
}

/** API calls the relay forwards: method + path below /api/v1/, with the POST body shape. */
const API_ROUTES: readonly ApiRoute[] = [
  { method: "GET", path: "subtitles" },
  { method: "POST", path: "download", body: downloadBody },
  { method: "POST", path: "login", body: loginBody },
  { method: "GET", path: "infos/user" },
];

export type Target =
  | { kind: "api"; url: string; method: "GET" | "POST"; body?: z.ZodType }
  | { kind: "file"; url: string; method: "GET" };

/** A download URL is safe to fetch: https, default port, no userinfo, OpenSubtitles host. */
export function safeFileUrl(raw: string, base?: string): string | null {
  if (raw.length > MAX_QUERY_CHARS) return null;
  let target: URL;
  try {
    target = new URL(raw, base);
  } catch {
    return null;
  }
  const hostOk = FILE_HOST_SUFFIXES.some((suffix) => target.hostname.endsWith(suffix));
  const clean = target.protocol === "https:" && target.port === "";
  return hostOk && clean && target.username === "" && target.password === "" ? target.href : null;
}

function apiTarget(method: string, url: URL): Target | null {
  const path = url.pathname.slice(API_PREFIX.length);
  const route = API_ROUTES.find((r) => r.path === path && r.method === method);
  if (!route || url.search.length > MAX_QUERY_CHARS) return null;
  const target: Target = {
    kind: "api",
    url: `${OPENSUBTITLES_API}${route.path}${url.search}`,
    method: route.method,
  };
  return route.body ? { ...target, body: route.body } : target;
}

export function resolveTarget(request: Request): Target | null {
  const url = new URL(request.url);
  if (url.pathname.startsWith(API_PREFIX)) return apiTarget(request.method, url);
  if (url.pathname !== FILE_PATH || request.method !== "GET") return null;
  const file = safeFileUrl(url.searchParams.get("url") ?? "");
  return file === null ? null : { kind: "file", url: file, method: "GET" };
}

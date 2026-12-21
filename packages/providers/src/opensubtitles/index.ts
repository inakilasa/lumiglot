// OpenSubtitles provider through the Lumiglot relay (ADR-0002, apps/relay).
import type {
  ProviderCtx,
  SubtitleCandidate,
  SubtitleProvider,
  SubtitleQuery,
} from "@lumiglot/core";
import { ProviderError } from "@lumiglot/core";
import { isExpired } from "./jwt";
import { downloadSchema, loginSchema, type SearchItem, searchSchema } from "./schema";

export const DEFAULT_RELAY_URL = "https://lumiglot-relay.porton-7k2q.workers.dev";
const PROVIDER_ID = "opensubtitles";
const LANG = /^[a-z]{2,3}(-[a-z]{2})?$/;
const IMDB = /^tt(\d{1,10})$/;
const SMALL = 64 * 1024;
/** The relay refuses query strings above 1024 chars. */
const MAX_QUERY_CHARS = 1000;

function fail(message: string): never {
  throw new ProviderError("invalid-request", PROVIDER_ID, message);
}

/** The stored login token unless its own `exp` says it is already expired. */
function usableToken(ctx: ProviderCtx): string | undefined {
  const stored = ctx.getOptionalSecret("loginToken");
  return stored !== undefined && isExpired(stored) ? undefined : stored;
}

function authHeaders(ctx: ProviderCtx, token: string | undefined): Record<string, string> {
  return {
    "Api-Key": ctx.getSecret("apiKey"),
    Accept: "application/json",
    ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
  };
}

/** A 401 while a login token went along is taken as the session (search proves the API key). */
async function asSession<T>(sentToken: boolean, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (sentToken && error instanceof ProviderError && error.status === 401) {
      throw new ProviderError(
        "session-expired",
        PROVIDER_ID,
        "Login session expired or rejected",
        error.status,
      );
    }
    throw error;
  }
}

function wholeNumber(value: number | undefined, name: string, min = 0): string | undefined {
  if (value === undefined) return undefined;
  const ok = Number.isInteger(value) && value >= min && value <= 1e9;
  return ok ? String(value) : fail(`invalid ${name}`);
}

function titleQuery(title: string | undefined): string | undefined {
  const trimmed = title?.trim().toLowerCase();
  return trimmed ? Array.from(trimmed).slice(0, 200).join("") : undefined;
}

/**
 * OpenSubtitles redirects (which the relay refuses) unless params are lowercase, sorted, and
 * never set to a default value, e.g. machine_translated=exclude (verified live 2026-12-16).
 */
export function searchParams(query: SubtitleQuery): string {
  const lang = query.lang.toLowerCase();
  if (!LANG.test(lang)) fail("invalid language");
  const isEpisode = query.season !== undefined || query.episode !== undefined;
  const imdb =
    query.imdbId === undefined
      ? undefined
      : (IMDB.exec(query.imdbId)?.[1] ?? fail("invalid imdb id"));
  const params: Record<string, string | undefined> = {
    ai_translated: "exclude",
    episode_number: wholeNumber(query.episode, "episode"),
    [isEpisode ? "parent_imdb_id" : "imdb_id"]:
      imdb === undefined ? undefined : String(Number(imdb)),
    [isEpisode ? "parent_tmdb_id" : "tmdb_id"]: wholeNumber(query.tmdbId, "tmdb id", 1),
    languages: lang,
    query: imdb === undefined && query.tmdbId === undefined ? titleQuery(query.title) : undefined,
    season_number: wholeNumber(query.season, "season"),
  };
  if (
    !params.imdb_id &&
    !params.parent_imdb_id &&
    !params.tmdb_id &&
    !params.parent_tmdb_id &&
    !params.query
  ) {
    fail("search needs an IMDb id, a TMDB id or a title");
  }
  const entries = Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]));
  const encoded = new URLSearchParams(entries.sort(([a], [b]) => (a < b ? -1 : 1))).toString();
  return encoded.length <= MAX_QUERY_CHARS ? encoded : fail("search too long");
}

function toCandidate(item: SearchItem, fallbackLang: string): SubtitleCandidate | null {
  const file = item.attributes.files[0];
  if (file === undefined) return null;
  const { fps, download_count, ratings, hearing_impaired } = item.attributes;
  return {
    providerId: PROVIDER_ID,
    id: String(file.file_id),
    lang: item.attributes.language ?? fallbackLang,
    release: item.attributes.release ?? "",
    format: "srt",
    ...(fps ? { fps } : {}),
    ...(download_count == null ? {} : { downloads: download_count }),
    ...(ratings == null ? {} : { rating: ratings }),
    ...(hearing_impaired == null ? {} : { hearingImpaired: hearing_impaired }),
  };
}

export interface OpenSubtitlesProvider extends SubtitleProvider {
  /** Exchanges the user's OpenSubtitles login for a token (store it as the "loginToken" secret). */
  login(credentials: { username: string; password: string }, ctx: ProviderCtx): Promise<string>;
}

function relayOrigin(relayUrl: string): URL {
  let relay: URL;
  try {
    relay = new URL(relayUrl);
  } catch {
    return fail("invalid relay URL");
  }
  const clean =
    relay.protocol === "https:" && relay.port === "" && !relay.username && !relay.password;
  return clean ? relay : fail("relay must be https on the default port, without credentials");
}

const validCredential = (value: string) => value.length >= 1 && value.length <= 200;

export function createOpenSubtitlesProvider(
  relayUrl: string = DEFAULT_RELAY_URL,
): OpenSubtitlesProvider {
  const relay = relayOrigin(relayUrl);
  const api = `${relay.origin}/opensubtitles/api/v1`;
  const post = (path: string, headers: Record<string, string>, body: string) => ({
    url: `${api}/${path}`,
    method: "POST" as const,
    headers: { ...headers, "Content-Type": "application/json" },
    body,
    maxBytes: SMALL,
  });
  return {
    id: PROVIDER_ID,
    displayName: "OpenSubtitles",
    hosts: [relay.hostname],
    secrets: ["apiKey", "loginToken"],
    termsUrl: "https://www.opensubtitles.com/en/terms-of-service",

    async search(query: SubtitleQuery, ctx: ProviderCtx) {
      const url = `${api}/subtitles?${searchParams(query)}`;
      const headers = authHeaders(ctx, usableToken(ctx));
      const response = await ctx.requestJson({ url, headers, maxBytes: 1024 * 1024 }, searchSchema);
      return response.data.map((item) => toCandidate(item, query.lang)).filter((c) => c !== null);
    },

    async download(candidate: SubtitleCandidate, ctx: ProviderCtx) {
      if (!/^[1-9]\d{0,11}$/.test(candidate.id)) fail("invalid file id");
      const body = JSON.stringify({ file_id: Number(candidate.id) });
      const token = usableToken(ctx);
      const request = post("download", authHeaders(ctx, token), body);
      const { link } = await asSession(token !== undefined, () =>
        ctx.requestJson(request, downloadSchema),
      );
      return ctx.requestText({
        url: `${relay.origin}/opensubtitles/file?url=${encodeURIComponent(link)}`,
      });
    },

    async login(credentials, ctx) {
      const { username, password } = credentials;
      if (!validCredential(username) || !validCredential(password)) {
        fail("username and password must be 1-200 characters");
      }
      const headers = { "Api-Key": ctx.getSecret("apiKey"), Accept: "application/json" };
      const body = JSON.stringify({ username, password });
      return (await ctx.requestJson(post("login", headers, body), loginSchema)).token;
    },
  };
}

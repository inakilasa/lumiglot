// TMDB catalog provider (ADR-0002): direct from the browser with the user's read access token.
import type {
  CatalogDetails,
  CatalogEpisode,
  CatalogItem,
  CatalogProvider,
  ProviderCtx,
} from "@lumiglot/core";
import { ProviderError } from "@lumiglot/core";
import { movieSchema, type SearchResult, searchSchema, seasonSchema, tvSchema } from "./schema";

const HOST = "api.themoviedb.org";
const PROVIDER_ID = "tmdb";
const SECRET = "readAccessToken";
const IMDB_ID = /^tt\d{1,10}$/;
// TMDB responses we use are a few KB; keep the cap well below the context default.
const MAX_BYTES = 256 * 1024;

// Titles in English on purpose: learners study the original; localised titles come later.
function api(path: string, params: Record<string, string> = {}): string {
  const query = new URLSearchParams({ language: "en-US", ...params });
  return `https://${HOST}/3/${path}?${query}`;
}

function headers(ctx: ProviderCtx): Record<string, string> {
  return { Authorization: `Bearer ${ctx.getSecret(SECRET)}`, Accept: "application/json" };
}

function numericId(value: string): string {
  if (!/^[1-9]\d{0,9}$/.test(value)) {
    throw new ProviderError("invalid-request", PROVIDER_ID, "invalid catalog id");
  }
  return value;
}

function yearOf(date: string | undefined): { year?: number } {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year > 1800 ? { year } : {};
}

function imdbOf(value: string | null | undefined): { imdbId?: string } {
  return value && IMDB_ID.test(value) ? { imdbId: value } : {};
}

function positive(value: number | null | undefined): number | undefined {
  return value ? value : undefined;
}

function toItem(result: SearchResult): CatalogItem | null {
  if ("title" in result) {
    const base = { providerId: PROVIDER_ID, id: String(result.id), kind: "movie" as const };
    return { ...base, title: result.title, ...yearOf(result.release_date) };
  }
  if ("name" in result) {
    const base = { providerId: PROVIDER_ID, id: String(result.id), kind: "series" as const };
    return { ...base, title: result.name, ...yearOf(result.first_air_date) };
  }
  return null;
}

async function movieDetails(id: string, ctx: ProviderCtx): Promise<CatalogDetails> {
  const movie = await ctx.requestJson(
    { url: api(`movie/${id}`), headers: headers(ctx), maxBytes: MAX_BYTES },
    movieSchema,
  );
  const runtimeMin = positive(movie.runtime);
  return {
    providerId: PROVIDER_ID,
    id: String(movie.id),
    kind: "movie",
    title: movie.title,
    ...yearOf(movie.release_date),
    ...imdbOf(movie.imdb_id),
    ...(runtimeMin === undefined ? {} : { runtimeMin }),
  };
}

async function seriesDetails(id: string, ctx: ProviderCtx): Promise<CatalogDetails> {
  const url = api(`tv/${id}`, { append_to_response: "external_ids" });
  const tv = await ctx.requestJson({ url, headers: headers(ctx), maxBytes: MAX_BYTES }, tvSchema);
  const runtimeMin = positive(tv.episode_run_time?.[0]);
  const seasons = (tv.seasons ?? [])
    .filter((season) => season.season_number > 0)
    .map((season) => ({ number: season.season_number, episodeCount: season.episode_count }));
  return {
    providerId: PROVIDER_ID,
    id: String(tv.id),
    kind: "series",
    title: tv.name,
    ...yearOf(tv.first_air_date),
    ...imdbOf(tv.external_ids?.imdb_id),
    ...(runtimeMin === undefined ? {} : { runtimeMin }),
    seasons,
  };
}

export const tmdbProvider: CatalogProvider = {
  id: PROVIDER_ID,
  displayName: "TMDB",
  hosts: [HOST],
  secrets: [SECRET],
  termsUrl: "https://www.themoviedb.org/api-terms-of-use",

  async search(query, ctx) {
    const trimmed = query.trim().slice(0, 200);
    if (trimmed === "") return [];
    const url = api("search/multi", { query: trimmed, include_adult: "false", page: "1" });
    const response = await ctx.requestJson(
      { url, headers: headers(ctx), maxBytes: MAX_BYTES },
      searchSchema,
    );
    return response.results.map(toItem).filter((item) => item !== null);
  },

  async details(item, ctx) {
    const id = numericId(item.id);
    return item.kind === "movie" ? movieDetails(id, ctx) : seriesDetails(id, ctx);
  },

  async episodes(seriesId, season, ctx): Promise<CatalogEpisode[]> {
    if (!Number.isInteger(season) || season < 1 || season > 9999) {
      throw new ProviderError("invalid-request", PROVIDER_ID, "invalid season");
    }
    const url = api(`tv/${numericId(seriesId)}/season/${season}`);
    const response = await ctx.requestJson(
      { url, headers: headers(ctx), maxBytes: MAX_BYTES },
      seasonSchema,
    );
    return response.episodes
      .filter((episode) => episode.season_number === season)
      .map((episode) => {
        const runtimeMin = positive(episode.runtime);
        return {
          season: episode.season_number,
          number: episode.episode_number,
          title: episode.name,
          ...(runtimeMin === undefined ? {} : { runtimeMin }),
        };
      });
  },
};

// TMDB catalog provider (ADR-0002, ADR-0020): direct from the browser with the user's read access token.
import type {
  CatalogKind,
  CatalogList,
  CatalogOptions,
  CatalogPage,
  CatalogProvider,
  ProviderCtx,
} from "@lumiglot/core";
import type { z } from "zod";
import {
  episodeItem,
  mixedItem,
  movieDetails,
  movieItem,
  PROVIDER_ID,
  seriesDetails,
  seriesItem,
} from "./items";
import {
  discoverRequest,
  invalid,
  MAX_PAGE,
  searchRequest,
  type TmdbRequest,
  trendingRequest,
} from "./requests";
import {
  mixedPageSchema,
  moviePageSchema,
  movieSchema,
  seasonSchema,
  tvPageSchema,
  tvSchema,
} from "./schema";

const HOST = "api.themoviedb.org";
const SECRET = "readAccessToken";
// A long season with its texts is the largest answer we use.
const MAX_BYTES = 1024 * 1024;
const LANGUAGE = /^[a-z]{2}-[A-Z]{2}$/;
const NOTHING: CatalogPage = { items: [], hasMore: false };

function numericId(value: string): string {
  if (!/^[1-9]\d{0,9}$/.test(value)) throw invalid("catalog id");
  return value;
}

function pageOf({ page = 1 }: CatalogOptions): string {
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) throw invalid("page");
  return String(page);
}

/** Films and series in turns, so neither hides the other. */
function interleave(a: CatalogPage, b: CatalogPage): CatalogPage {
  const length = Math.max(a.items.length, b.items.length);
  const items = Array.from({ length }, (_, i) => [a.items[i], b.items[i]])
    .flat()
    .filter((item) => item !== undefined);
  return { items, hasMore: a.hasMore || b.hasMore };
}

async function get<T extends z.ZodType>(
  { path, params }: TmdbRequest,
  schema: T,
  ctx: ProviderCtx,
  language = "en-US",
): Promise<z.output<T>> {
  if (!LANGUAGE.test(language)) throw invalid("language");
  const url = `https://${HOST}/3/${path}?${new URLSearchParams({ language, ...params })}`;
  const headers = { Authorization: `Bearer ${ctx.getSecret(SECRET)}`, Accept: "application/json" };
  return (await ctx.requestJson({ url, headers, maxBytes: MAX_BYTES }, schema)) as z.output<T>;
}

async function getPage(
  request: TmdbRequest,
  kind: CatalogKind | undefined,
  ctx: ProviderCtx,
  options: CatalogOptions,
): Promise<CatalogPage> {
  const paged = { ...request, params: { ...request.params, page: pageOf(options) } };
  const { language } = options;
  const more = (r: { page: number; total_pages: number }) =>
    r.page < Math.min(r.total_pages, MAX_PAGE);
  if (kind === "movie") {
    const r = await get(paged, moviePageSchema, ctx, language);
    return { items: r.results.filter((m) => !m.adult).map(movieItem), hasMore: more(r) };
  }
  if (kind === "series") {
    const r = await get(paged, tvPageSchema, ctx, language);
    return { items: r.results.filter((s) => !s.adult).map(seriesItem), hasMore: more(r) };
  }
  const r = await get(paged, mixedPageSchema, ctx, language);
  return { items: r.results.map(mixedItem).filter((item) => item !== null), hasMore: more(r) };
}

export const tmdbProvider: CatalogProvider = {
  id: PROVIDER_ID,
  displayName: "TMDB",
  hosts: [HOST],
  secrets: [SECRET],
  termsUrl: "https://www.themoviedb.org/api-terms-of-use",

  async browse(list: CatalogList, ctx: ProviderCtx, options: CatalogOptions = {}) {
    if (list.sort === "trending")
      return getPage(trendingRequest(list.kind), list.kind, ctx, options);
    const of = (kind: CatalogKind) => {
      const request = discoverRequest(list, kind);
      return request ? getPage(request, kind, ctx, options) : Promise.resolve(NOTHING);
    };
    if (list.kind) return of(list.kind);
    const [movies, series] = await Promise.all([of("movie"), of("series")]);
    return interleave(movies, series);
  },

  async search(
    query: string,
    ctx: ProviderCtx,
    options: CatalogOptions & { kind?: CatalogKind } = {},
  ) {
    const trimmed = query.trim().slice(0, 200);
    if (trimmed === "") return NOTHING;
    return getPage(searchRequest(trimmed, options.kind), options.kind, ctx, options);
  },

  async details(
    item: { id: string; kind: CatalogKind },
    ctx: ProviderCtx,
    { language }: Pick<CatalogOptions, "language"> = {},
  ) {
    const id = numericId(item.id);
    if (item.kind === "movie")
      return movieDetails(
        await get({ path: `movie/${id}`, params: {} }, movieSchema, ctx, language),
      );
    const request = { path: `tv/${id}`, params: { append_to_response: "external_ids" } };
    return seriesDetails(await get(request, tvSchema, ctx, language));
  },

  async episodes(
    seriesId: string,
    season: number,
    ctx: ProviderCtx,
    { language }: Pick<CatalogOptions, "language"> = {},
  ) {
    if (!Number.isInteger(season) || season < 1 || season > 9999) throw invalid("season");
    const request = { path: `tv/${numericId(seriesId)}/season/${season}`, params: {} };
    const { episodes } = await get(request, seasonSchema, ctx, language);
    return episodes.filter((episode) => episode.season_number === season).map(episodeItem);
  },
};

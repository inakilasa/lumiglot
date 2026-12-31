// TMDB catalog provider: with the user's own read access token, direct from the browser (ADR-0002),
// or without any key through the Lumiglot relay, which holds the project's (ADR-0020).
import type {
  CatalogKind,
  CatalogList,
  CatalogOptions,
  CatalogPage,
  CatalogProvider,
  ProviderCtx,
} from "@lumiglot/core";
import { DEFAULT_RELAY_URL, ProviderError } from "@lumiglot/core";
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

const DIRECT = "https://api.themoviedb.org/3/";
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

/** The relay has no catalog (404: an older one; 503: no key set): the user's own key is needed. */
function relayError(error: unknown): unknown {
  const off = error instanceof ProviderError && (error.status === 404 || error.status === 503);
  return off
    ? new ProviderError("missing-key", PROVIDER_ID, `Missing user key "${SECRET}"`)
    : error;
}

class TmdbCatalog implements CatalogProvider {
  readonly id = PROVIDER_ID;
  readonly displayName = "TMDB";
  readonly termsUrl = "https://www.themoviedb.org/api-terms-of-use";
  readonly hosts: readonly string[];
  readonly secrets: readonly string[];
  readonly #base: string;
  readonly #relay: boolean;

  constructor(access: "user-key" | "relay") {
    this.#relay = access === "relay";
    this.#base = this.#relay ? `${DEFAULT_RELAY_URL}/tmdb/3/` : DIRECT;
    this.hosts = [new URL(this.#base).hostname];
    this.secrets = this.#relay ? [] : [SECRET];
  }

  async #get<T extends z.ZodType>(
    { path, params }: TmdbRequest,
    schema: T,
    ctx: ProviderCtx,
    language = "en-US",
  ): Promise<z.output<T>> {
    if (!LANGUAGE.test(language)) throw invalid("language");
    const url = `${this.#base}${path}?${new URLSearchParams({ language, ...params })}`;
    const auth = this.#relay ? {} : { Authorization: `Bearer ${ctx.getSecret(SECRET)}` };
    const request = { url, headers: { ...auth, Accept: "application/json" }, maxBytes: MAX_BYTES };
    try {
      return (await ctx.requestJson(request, schema)) as z.output<T>;
    } catch (error) {
      throw this.#relay ? relayError(error) : error;
    }
  }

  async #page(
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
      const r = await this.#get(paged, moviePageSchema, ctx, language);
      return { items: r.results.filter((m) => !m.adult).map(movieItem), hasMore: more(r) };
    }
    if (kind === "series") {
      const r = await this.#get(paged, tvPageSchema, ctx, language);
      return { items: r.results.filter((s) => !s.adult).map(seriesItem), hasMore: more(r) };
    }
    const r = await this.#get(paged, mixedPageSchema, ctx, language);
    return { items: r.results.map(mixedItem).filter((item) => item !== null), hasMore: more(r) };
  }

  async browse(list: CatalogList, ctx: ProviderCtx, options: CatalogOptions = {}) {
    if (list.sort === "trending")
      return this.#page(trendingRequest(list.kind), list.kind, ctx, options);
    const of = (kind: CatalogKind) => {
      const request = discoverRequest(list, kind);
      return request ? this.#page(request, kind, ctx, options) : Promise.resolve(NOTHING);
    };
    if (list.kind) return of(list.kind);
    const [movies, series] = await Promise.all([of("movie"), of("series")]);
    return interleave(movies, series);
  }

  async search(
    query: string,
    ctx: ProviderCtx,
    options: CatalogOptions & { kind?: CatalogKind } = {},
  ) {
    const trimmed = query.trim().slice(0, 200);
    if (trimmed === "") return NOTHING;
    return this.#page(searchRequest(trimmed, options.kind), options.kind, ctx, options);
  }

  async details(
    item: { id: string; kind: CatalogKind },
    ctx: ProviderCtx,
    { language }: Pick<CatalogOptions, "language"> = {},
  ) {
    const id = numericId(item.id);
    if (item.kind === "movie")
      return movieDetails(
        await this.#get({ path: `movie/${id}`, params: {} }, movieSchema, ctx, language),
      );
    const request = { path: `tv/${id}`, params: { append_to_response: "external_ids" } };
    return seriesDetails(await this.#get(request, tvSchema, ctx, language));
  }

  async episodes(
    seriesId: string,
    season: number,
    ctx: ProviderCtx,
    { language }: Pick<CatalogOptions, "language"> = {},
  ) {
    if (!Number.isInteger(season) || season < 1 || season > 9999) throw invalid("season");
    const request = { path: `tv/${numericId(seriesId)}/season/${season}`, params: {} };
    const { episodes } = await this.#get(request, seasonSchema, ctx, language);
    return episodes.filter((episode) => episode.season_number === season).map(episodeItem);
  }
}

/** With the user's own key. */
export const tmdbProvider: CatalogProvider = new TmdbCatalog("user-key");
/** Without a key, when the relay offers the catalog; "missing-key" when it does not. */
export const tmdbRelayProvider: CatalogProvider = new TmdbCatalog("relay");

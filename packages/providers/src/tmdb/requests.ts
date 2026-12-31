// Which TMDB v3 address answers each question (developer.themoviedb.org). Pure.
import type { CatalogGenre, CatalogKind, CatalogList } from "@lumiglot/core";
import { ProviderError } from "@lumiglot/core";
import { PROVIDER_ID } from "./items";

/** TMDB answers nothing beyond this page. */
export const MAX_PAGE = 500;
/** Enough votes for "best rated" to mean something. */
const RATED_MIN_VOTES = "500";

/** TMDB numbers its genres apart for films and series; some exist only for films. */
const GENRE_IDS: Record<CatalogGenre, { movie: string; series?: string }> = {
  comedy: { movie: "35", series: "35" },
  drama: { movie: "18", series: "18" },
  action: { movie: "28", series: "10759" },
  crime: { movie: "80", series: "80" },
  animation: { movie: "16", series: "16" },
  scifi: { movie: "878", series: "10765" },
  family: { movie: "10751", series: "10751" },
  mystery: { movie: "9648", series: "9648" },
  documentary: { movie: "99", series: "99" },
  romance: { movie: "10749" },
  thriller: { movie: "53" },
  horror: { movie: "27" },
};

export const invalid = (what: string) =>
  new ProviderError("invalid-request", PROVIDER_ID, `invalid ${what}`);

export interface TmdbRequest {
  path: string;
  params: Record<string, string>;
}

const segment = (kind: CatalogKind) => (kind === "movie" ? "movie" : "tv");

export function trendingRequest(kind: CatalogKind | undefined): TmdbRequest {
  return { path: `trending/${kind ? segment(kind) : "all"}/week`, params: {} };
}

/** Null when the genre does not exist for this kind (there is nothing to ask). */
export function discoverRequest(list: CatalogList, kind: CatalogKind): TmdbRequest | null {
  const genre = list.genre && GENRE_IDS[list.genre][kind];
  if (list.genre && !genre) return null;
  if (list.originalLang !== undefined && !/^[a-z]{2}$/.test(list.originalLang))
    throw invalid("language");
  return {
    path: `discover/${segment(kind)}`,
    params: {
      include_adult: "false",
      sort_by: list.sort === "rated" ? "vote_average.desc" : "popularity.desc",
      ...(list.sort === "rated" ? { "vote_count.gte": RATED_MIN_VOTES } : {}),
      ...(genre ? { with_genres: genre } : {}),
      ...(list.originalLang ? { with_original_language: list.originalLang } : {}),
    },
  };
}

export function searchRequest(query: string, kind: CatalogKind | undefined): TmdbRequest {
  return {
    path: `search/${kind ? segment(kind) : "multi"}`,
    params: { query, include_adult: "false" },
  };
}

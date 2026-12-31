// TMDB answers → Lumiglot's catalog items. Pure.
import type { CatalogDetails, CatalogEpisode, CatalogItem } from "@lumiglot/core";
import type { z } from "zod";
import type {
  MixedResult,
  MovieResult,
  movieSchema,
  seasonSchema,
  TvResult,
  tvSchema,
} from "./schema";

export const PROVIDER_ID = "tmdb";
const IMDB_ID = /^tt\d{1,10}$/;
/** Fewer votes than this say little about a title. */
const MIN_VOTES = 20;

function yearOf(date: string | null | undefined): { year?: number } {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year > 1800 ? { year } : {};
}

function imdbOf(value: string | null | undefined): { imdbId?: string } {
  return value && IMDB_ID.test(value) ? { imdbId: value } : {};
}

function ratingOf(raw: Pick<MovieResult, "vote_average" | "vote_count">): { rating?: number } {
  const known = raw.vote_average && (raw.vote_count ?? 0) >= MIN_VOTES;
  return known ? { rating: Math.round((raw.vote_average ?? 0) * 10) / 10 } : {};
}

const optional = <K extends string, V>(key: K, value: V | null | undefined | "" | 0) =>
  (value ? { [key]: value } : {}) as { [P in K]?: V };

export function movieItem(raw: MovieResult): CatalogItem {
  return {
    providerId: PROVIDER_ID,
    id: String(raw.id),
    kind: "movie",
    title: raw.title,
    ...yearOf(raw.release_date),
    ...optional("originalTitle", raw.original_title === raw.title ? "" : raw.original_title),
    ...optional("poster", raw.poster_path),
    ...ratingOf(raw),
  };
}

export function seriesItem(raw: TvResult): CatalogItem {
  return {
    providerId: PROVIDER_ID,
    id: String(raw.id),
    kind: "series",
    title: raw.name,
    ...yearOf(raw.first_air_date),
    ...optional("originalTitle", raw.original_name === raw.name ? "" : raw.original_name),
    ...optional("poster", raw.poster_path),
    ...ratingOf(raw),
  };
}

export function mixedItem(raw: MixedResult): CatalogItem | null {
  if ("title" in raw) return raw.adult ? null : movieItem(raw);
  if ("name" in raw) return raw.adult ? null : seriesItem(raw);
  return null;
}

type RawMovie = z.infer<typeof movieSchema>;
type RawTv = z.infer<typeof tvSchema>;

const texts = (raw: Pick<RawMovie, "overview" | "backdrop_path" | "genres">) => ({
  ...optional("overview", raw.overview),
  ...optional("backdrop", raw.backdrop_path),
  ...(raw.genres?.length ? { genres: raw.genres.map((genre) => genre.name) } : {}),
});

export function movieDetails(raw: RawMovie): CatalogDetails {
  return {
    ...movieItem(raw),
    ...imdbOf(raw.imdb_id),
    ...optional("runtimeMin", raw.runtime),
    ...texts(raw),
  };
}

export function seriesDetails(raw: RawTv): CatalogDetails {
  const seasons = (raw.seasons ?? [])
    .filter((season) => season.season_number > 0)
    .map((season) => ({ number: season.season_number, episodeCount: season.episode_count }));
  return {
    ...seriesItem(raw),
    ...imdbOf(raw.external_ids?.imdb_id),
    ...optional("runtimeMin", raw.episode_run_time?.[0]),
    ...texts(raw),
    seasons,
  };
}

export function episodeItem(raw: z.infer<typeof seasonSchema>["episodes"][number]): CatalogEpisode {
  return {
    season: raw.season_number,
    number: raw.episode_number,
    title: raw.name,
    ...optional("runtimeMin", raw.runtime),
    ...optional("overview", raw.overview),
    ...optional("still", raw.still_path),
  };
}

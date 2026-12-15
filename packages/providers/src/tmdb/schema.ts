// zod shapes for the parts of TMDB v3 responses Lumiglot uses (developer.themoviedb.org).
import { z } from "zod";

const text = (max: number) => z.string().max(max);
const id = z.number().int().positive();
const date = text(10).optional();

const searchMovie = z.object({
  media_type: z.literal("movie"),
  id,
  title: text(500),
  release_date: date,
});
const searchTv = z.object({
  media_type: z.literal("tv"),
  id,
  name: text(500),
  first_air_date: date,
});
// People and future media types are kept loose and dropped.
const searchOther = z.object({ media_type: text(20) });

export const searchSchema = z.object({
  results: z.array(z.union([searchMovie, searchTv, searchOther])).max(100),
});

const externalIds = z.object({ imdb_id: text(20).nullable().optional() }).optional();

export const movieSchema = z.object({
  id,
  title: text(500),
  release_date: date,
  runtime: z.number().int().nonnegative().nullable().optional(),
  imdb_id: text(20).nullable().optional(),
});

export const tvSchema = z.object({
  id,
  name: text(500),
  first_air_date: date,
  episode_run_time: z.array(z.number().int().nonnegative()).max(50).optional(),
  external_ids: externalIds,
  seasons: z
    .array(
      z.object({
        season_number: z.number().int().nonnegative(),
        episode_count: z.number().int().nonnegative(),
      }),
    )
    .max(500)
    .optional(),
});

export const seasonSchema = z.object({
  episodes: z
    .array(
      z.object({
        season_number: z.number().int().nonnegative(),
        episode_number: z.number().int().nonnegative(),
        name: text(500),
        runtime: z.number().int().nonnegative().nullable().optional(),
      }),
    )
    .max(1000),
});

export type SearchResult = z.infer<typeof searchSchema>["results"][number];

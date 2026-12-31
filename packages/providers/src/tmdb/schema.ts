// zod shapes for the parts of TMDB v3 responses Lumiglot uses (developer.themoviedb.org).
import { z } from "zod";

const text = (max: number) => z.string().max(max);
const id = z.number().int().positive();
const date = text(10).nullable().optional();
/** `/name.jpg`; anything else is dropped (no picture) instead of failing the whole answer. */
const image = z
  .string()
  .regex(/^\/[\w-]{1,100}\.(?:jpg|png)$/)
  .nullable()
  .optional()
  .catch(undefined);
const votes = {
  vote_average: z.number().min(0).max(10).optional().catch(undefined),
  vote_count: z.number().int().nonnegative().optional().catch(undefined),
};
const overview = text(10_000).nullable().optional();

const movieFields = {
  id,
  title: text(500),
  original_title: text(500).optional(),
  release_date: date,
  poster_path: image,
  adult: z.boolean().optional(),
  ...votes,
};
const tvFields = {
  id,
  name: text(500),
  original_name: text(500).optional(),
  first_air_date: date,
  poster_path: image,
  adult: z.boolean().optional(),
  ...votes,
};

const page = <T extends z.ZodType>(result: T) =>
  z.object({
    page: z.number().int().positive(),
    total_pages: z.number().int().nonnegative(),
    results: z.array(result).max(100),
  });

/** Lists that hold films and series together say which is which. */
export const mixedPageSchema = page(
  z.union([
    z.object({ media_type: z.literal("movie"), ...movieFields }),
    z.object({ media_type: z.literal("tv"), ...tvFields }),
    // People and future media types are kept loose and dropped.
    z.object({ media_type: text(20) }),
  ]),
);
export const moviePageSchema = page(z.object(movieFields));
export const tvPageSchema = page(z.object(tvFields));

const genres = z
  .array(z.object({ name: text(100) }))
  .max(50)
  .optional();

export const movieSchema = z.object({
  ...movieFields,
  runtime: z.number().int().nonnegative().nullable().optional(),
  imdb_id: text(20).nullable().optional(),
  backdrop_path: image,
  overview,
  genres,
});

export const tvSchema = z.object({
  ...tvFields,
  episode_run_time: z.array(z.number().int().nonnegative()).max(50).optional(),
  external_ids: z.object({ imdb_id: text(20).nullable().optional() }).optional(),
  backdrop_path: image,
  overview,
  genres,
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
        overview,
        still_path: image,
      }),
    )
    .max(1000),
});

export type MixedResult = z.infer<typeof mixedPageSchema>["results"][number];
export type MovieResult = z.infer<typeof moviePageSchema>["results"][number];
export type TvResult = z.infer<typeof tvPageSchema>["results"][number];

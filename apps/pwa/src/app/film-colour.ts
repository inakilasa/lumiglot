// Every film has its own colour, always the same: worked out from its title, never stored.

/** Names of the palettes in styles/film.css (`[data-film="…"]`). */
export const FILM_COLOURS = ["amber", "blue", "green", "red", "teal", "pink"] as const;
export type FilmColour = (typeof FILM_COLOURS)[number];

/** A film and its history row, or two episodes of a series, share the title before the details. */
const bareTitle = (title: string): string =>
  (title.split(" · ")[0] ?? title)
    .replace(/ \(\d{4}\)$/, "")
    .trim()
    .toLowerCase();

/** Whether two titles name the same film. */
export const sameFilm = (a: string | undefined, b: string | undefined): boolean =>
  bareTitle(a ?? "") === bareTitle(b ?? "");

export function filmColour(title: string | undefined): FilmColour {
  let hash = 0;
  for (const char of bareTitle(title ?? "")) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return FILM_COLOURS[hash % FILM_COLOURS.length] as FilmColour;
}

// The same rule as the app (apps/pwa/src/app/film-colour.ts): a film's colour comes from its title,
// so a film has one colour on the phone app, on this remote and over the picture.
export const FILM_COLOURS = ["amber", "blue", "green", "red", "teal", "pink"] as const;
export type FilmColour = (typeof FILM_COLOURS)[number];

export function filmColour(title: string): FilmColour {
  const bare = (title.split(" · ")[0] ?? title)
    .replace(/ \(\d{4}\)$/, "")
    .trim()
    .toLowerCase();
  let hash = 0;
  for (const char of bare) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return FILM_COLOURS[hash % FILM_COLOURS.length] ?? "blue";
}

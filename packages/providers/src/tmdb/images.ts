// Pictures of the catalog: TMDB's image service, by path and size (no key, no request here).
const HOST = "https://image.tmdb.org/t/p/";
const PATH = /^\/[\w-]{1,100}\.(?:jpg|png)$/;

/** Widths TMDB serves that Lumiglot uses. */
export type ImageWidth = 185 | 300 | 342 | 780;

/** Null unless `path` is a plain picture name: the address can only be TMDB's image host. */
export function catalogImageUrl(path: string | undefined, width: ImageWidth): string | null {
  return path && PATH.test(path) ? `${HOST}w${width}${path}` : null;
}

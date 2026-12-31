// Pages of the catalog, kept in memory for a while: going back and forth asks nothing again.
import type { CatalogKind, CatalogList, CatalogPage } from "@lumiglot/core";
import { contextFor, tmdbProvider } from "../settings/access";
import { createBoundedMap } from "../watch/bounded-map";
import { catalogLanguage } from "../watch/catalog-language";

/** What a list of posters shows: a part of the catalog, or the answer to a search. */
export type Source = { list: CatalogList } | { query: string; kind?: CatalogKind };

const FRESH_MS = 30 * 60_000;
const kept = createBoundedMap<{ page: CatalogPage; at: number }>(80);

export const sourceKey = (source: Source, locale: string) => JSON.stringify([locale, source]);

export async function loadPage(source: Source, page: number, locale: string) {
  const key = `${page}:${sourceKey(source, locale)}`;
  const known = kept.get(key);
  if (known && Date.now() - known.at < FRESH_MS) return known.page;
  const options = { language: catalogLanguage(locale), page };
  const ctx = await contextFor(tmdbProvider);
  const loaded =
    "list" in source
      ? await tmdbProvider.browse(source.list, ctx, options)
      : await tmdbProvider.search(source.query, ctx, {
          ...options,
          ...(source.kind ? { kind: source.kind } : {}),
        });
  kept.set(key, { page: loaded, at: Date.now() });
  return loaded;
}

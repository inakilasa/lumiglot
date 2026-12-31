import type { CatalogItem } from "@lumiglot/core";

export const itemKey = (item: Pick<CatalogItem, "id" | "kind">) => `${item.kind}:${item.id}`;

/** Lists move while they are read: a title already shown is not shown twice. */
export function appendNew(shown: readonly CatalogItem[], more: readonly CatalogItem[]) {
  const known = new Set(shown.map(itemKey));
  return [
    ...shown,
    ...more.filter((item) => {
      const fresh = !known.has(itemKey(item));
      known.add(itemKey(item));
      return fresh;
    }),
  ];
}

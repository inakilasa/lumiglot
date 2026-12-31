import type { CatalogItem } from "@lumiglot/core";
import { filmColour } from "../app/film-colour";
import type { Translate } from "../i18n/i18n";
import { Picture } from "../ui/Picture";

interface Props {
  item: CatalogItem;
  t: Translate;
  disabled?: boolean;
  onPick: (item: CatalogItem) => void;
}

/** One title: its poster on its own colour (all there is when it has none) and its name below. */
export function Poster({ item, t, disabled = false, onPick }: Props) {
  const kind = t(item.kind === "movie" ? "watch.kind.movie" : "watch.kind.series");
  const year = item.year ? ` (${item.year})` : "";
  return (
    <button
      type="button"
      className="poster"
      aria-label={`${item.title}${year}, ${kind}`}
      data-film={filmColour(item.title)}
      disabled={disabled}
      onClick={() => onPick(item)}
    >
      <span className="poster-art" aria-hidden="true">
        <span className="poster-name">{item.title}</span>
        <Picture path={item.poster} width={342} />
      </span>
      <span className="poster-title">{item.title}</span>
      <span className="poster-meta">{[item.year, kind].filter(Boolean).join(" · ")}</span>
    </button>
  );
}

/** The place of posters still on their way, so nothing jumps when they come. */
export function PosterGhosts({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: identical, never reordered
    <li key={i} className="poster-ghost" aria-hidden="true" />
  ));
}

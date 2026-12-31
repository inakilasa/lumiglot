import { CATALOG_GENRES, type CatalogGenre, type CatalogKind } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";

const KINDS = [
  { kind: undefined, label: "catalog.kind.all" },
  { kind: "movie", label: "catalog.kind.movies" },
  { kind: "series", label: "catalog.kind.series" },
] as const;

const ONLY_FILMS: readonly CatalogGenre[] = ["romance", "thriller", "horror"];
export const genresFor = (kind: CatalogKind | undefined) =>
  CATALOG_GENRES.filter((genre) => kind !== "series" || !ONLY_FILMS.includes(genre));

export function KindPicker({
  kind,
  t,
  onKind,
}: {
  kind: CatalogKind | undefined;
  t: Translate;
  onKind: (kind: CatalogKind | undefined) => void;
}) {
  return (
    <fieldset className="segments catalog-kinds">
      <legend className="visually-hidden">{t("catalog.kind")}</legend>
      {KINDS.map((option) => (
        <label key={option.label}>
          <input
            type="radio"
            name="catalog-kind"
            checked={kind === option.kind}
            onChange={() => onKind(option.kind)}
          />
          {t(option.label)}
        </label>
      ))}
    </fieldset>
  );
}

export function GenrePicker({
  kind,
  genre,
  t,
  onGenre,
}: {
  kind: CatalogKind | undefined;
  genre: CatalogGenre | null;
  t: Translate;
  onGenre: (genre: CatalogGenre | null) => void;
}) {
  return (
    <fieldset className="genres">
      <legend className="visually-hidden">{t("catalog.genre")}</legend>
      {genresFor(kind).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={genre === name}
          onClick={() => onGenre(genre === name ? null : name)}
        >
          {t(`catalog.genre.${name}`)}
        </button>
      ))}
    </fieldset>
  );
}

import type { CatalogDetails, CatalogEpisode } from "@lumiglot/core";
import type { ReactNode, Ref } from "react";
import { filmColour } from "../app/film-colour";
import { useFilmColour } from "../app/useFilmColour";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { Picture } from "../ui/Picture";
import { EpisodePicker } from "../watch/EpisodePicker";

interface Props {
  details: CatalogDetails;
  /** Instead of the way on, while the details load or when they fail. */
  status: ReactNode;
  locale: string;
  t: Translate;
  /** How hard it is for the learner, when that is known. */
  level?: ReactNode;
  heading: Ref<HTMLHeadingElement>;
  /** Go on with the film, or with an episode of the series. */
  onChoose: (episode?: CatalogEpisode) => void;
  onBack: () => void;
  /** Where back leads, in words. */
  backLabel: string;
}

function facts(details: CatalogDetails, locale: string, t: Translate): string {
  const seasons = details.seasons?.length;
  const rating =
    details.rating !== undefined &&
    `★ ${details.rating.toLocaleString(locale, { minimumFractionDigits: 1 })}`;
  return [
    details.year,
    details.runtimeMin && details.kind === "movie" && `${details.runtimeMin} min`,
    seasons && fill(t(seasons === 1 ? "title.season" : "title.seasons"), { n: String(seasons) }),
    rating,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** One film or series before choosing it: what it is about, and the way to its subtitles. */
export function TitlePage({
  details,
  status,
  locale,
  t,
  level,
  heading,
  onChoose,
  onBack,
  backLabel,
}: Props) {
  useFilmColour(filmColour(details.title));
  return (
    <article className="title-page" aria-labelledby="title-name">
      <div className="title-art">
        <Picture path={details.backdrop ?? details.poster} width={780} eager />
        <button type="button" className="round" aria-label={backLabel} onClick={onBack}>
          <Icon name="back" />
        </button>
      </div>
      <h2 id="title-name" ref={heading} tabIndex={-1}>
        {details.title}
      </h2>
      <div className="title-facts">
        <p>{facts(details, locale, t)}</p>
        {details.genres && <p>{details.genres.join(", ")}</p>}
        {details.originalTitle && (
          <p>{fill(t("title.original"), { title: details.originalTitle })}</p>
        )}
      </div>
      {level}
      {status}
      {!status && details.kind === "movie" && (
        <button type="button" className="primary" onClick={() => onChoose()}>
          {t("title.choose")}
        </button>
      )}
      {details.overview && <p className="title-overview">{details.overview}</p>}
      {!status && details.kind === "series" && (
        <EpisodePicker details={details} locale={locale} t={t} onPick={onChoose} />
      )}
      <p className="attribution">{t("settings.tmdbAttribution")}</p>
    </article>
  );
}

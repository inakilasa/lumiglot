import type { CatalogDetails, CatalogEpisode } from "@lumiglot/core";
import { useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { Picture } from "../ui/Picture";
import { loadEpisodes } from "./flow";
import { TaskStatus } from "./TaskStatus";
import { useTask } from "./useTask";

interface Props {
  details: CatalogDetails;
  locale: string;
  t: Translate;
  onPick: (episode: CatalogEpisode) => void;
}

function EpisodeRow({ episode, onPick }: { episode: CatalogEpisode; onPick: Props["onPick"] }) {
  return (
    <li>
      <button type="button" className="episode" onClick={() => onPick(episode)}>
        <span className="episode-art" aria-hidden="true">
          <Picture path={episode.still} width={300} />
        </span>
        <span className="episode-name">
          {episode.number}. {episode.title}
        </span>
        {episode.runtimeMin && <span className="episode-meta">{episode.runtimeMin} min</span>}
        {episode.overview && <span className="episode-text">{episode.overview}</span>}
      </button>
    </li>
  );
}

export function EpisodePicker({ details, locale, t, onPick }: Props) {
  const seasons = details.seasons ?? [];
  const [season, setSeason] = useState(seasons[0]?.number ?? 1);
  const [episodes, setEpisodes] = useState<CatalogEpisode[]>([]);
  const { busy, error, detail, run } = useTask();

  useEffect(() => {
    setEpisodes([]);
    if (seasons.length === 0) return;
    void run(() => loadEpisodes(details.id, season, locale)).then((list) => {
      if (list) setEpisodes(list);
    });
  }, [details.id, season, seasons.length, locale, run]);

  if (seasons.length === 0) return <p className="hint">{t("watch.noEpisodes")}</p>;

  return (
    <div className="step">
      <label htmlFor="season">{t("watch.season")}</label>
      <select id="season" value={season} onChange={(e) => setSeason(Number(e.target.value))}>
        {seasons.map((s) => (
          <option key={s.number} value={s.number}>
            {t("watch.season")} {s.number}
          </option>
        ))}
      </select>
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      <ul className="episodes">
        {episodes.map((episode) => (
          <EpisodeRow key={episode.number} episode={episode} onPick={onPick} />
        ))}
      </ul>
    </div>
  );
}

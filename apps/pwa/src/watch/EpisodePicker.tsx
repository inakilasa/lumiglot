import type { CatalogDetails, CatalogEpisode } from "@lumiglot/core";
import { useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { loadEpisodes } from "./flow";
import { TaskStatus } from "./TaskStatus";
import { useTask } from "./useTask";

interface Props {
  details: CatalogDetails;
  t: Translate;
  onPick: (episode: CatalogEpisode) => void;
}

export function EpisodePicker({ details, t, onPick }: Props) {
  const seasons = details.seasons ?? [];
  const [season, setSeason] = useState(seasons[0]?.number ?? 1);
  const [episodes, setEpisodes] = useState<CatalogEpisode[]>([]);
  const { busy, error, detail, run } = useTask();

  useEffect(() => {
    setEpisodes([]);
    if (seasons.length === 0) return;
    void run(() => loadEpisodes(details.id, season)).then((list) => {
      if (list) setEpisodes(list);
    });
  }, [details.id, season, seasons.length, run]);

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
      <ul className="choices">
        {episodes.map((episode) => (
          <li key={episode.number}>
            <button type="button" onClick={() => onPick(episode)}>
              {episode.number}. {episode.title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

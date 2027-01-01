import type { Profile, StoredTrack } from "@lumiglot/core";
import { useEffect, useState } from "react";
import { studyDb } from "../data/db";
import { levelFor } from "../data/level";
import type { Translate } from "../i18n/i18n";
import { DifficultyBadge } from "../player/DifficultyBadge";
import { type CatalogTitle, storedTrackOf } from "./store";
import { useTrackLevel } from "./useTrackLevel";

interface Props extends CatalogTitle {
  profile: Profile;
  t: Translate;
}

/**
 * The level of a title in a catalogue, before choosing it. It comes from the text of its subtitles,
 * so it is only known (and only then shown) when they are on this device.
 */
export function TitleLevel({ providerId, catalogId, episode, profile, t }: Props) {
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const season = episode?.season;
  const number = episode?.number;
  useEffect(() => {
    let live = true;
    setTrack(null);
    const only = season === undefined || number === undefined ? undefined : { season, number };
    storedTrackOf(studyDb(), { providerId, catalogId, episode: only }).then(
      (found) => live && setTrack(found),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [providerId, catalogId, season, number]);
  return track && <TrackLevel track={track} profile={profile} t={t} />;
}

function TrackLevel({ track, profile, t }: { track: StoredTrack; profile: Profile; t: Translate }) {
  const { difficulty } = useTrackLevel(track, levelFor(profile, track.lang));
  return difficulty ? <DifficultyBadge difficulty={difficulty} t={t} /> : null;
}

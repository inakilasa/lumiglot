import { listHistory, type Profile, type StoredTrack, trackSchema } from "@lumiglot/core";
import { useEffect, useState } from "react";
import { studyDb } from "../data/db";
import type { Translate } from "../i18n/i18n";
import { DifficultyBadge } from "../player/DifficultyBadge";
import { useTrackLevel } from "./useTrackLevel";

export interface TitleLevelProps {
  providerId: string;
  catalogId: string;
  /** Only this episode; absent = the film, or the last episode opened of a series. */
  episode?: { season: number; number: number };
  profile: Profile;
  t: Translate;
}

type Wanted = Pick<TitleLevelProps, "providerId" | "catalogId"> & {
  season: number | undefined;
  number: number | undefined;
};

/** The subtitles of a title already on this device. Never downloads: downloads are few per day. */
async function storedTrackOf(wanted: Wanted): Promise<StoredTrack | null> {
  const db = studyDb();
  const entry = (await listHistory(db)).find(
    (row) =>
      row.providerId === wanted.providerId &&
      row.catalogId === wanted.catalogId &&
      (wanted.number === undefined ||
        (row.episode?.season === wanted.season && row.episode?.number === wanted.number)),
  );
  if (!entry) return null;
  const parsed = trackSchema.safeParse(await db.tracks.get(entry.trackId));
  return parsed.success ? parsed.data : null;
}

/**
 * The level of a title in a catalogue, before choosing it. It comes from the text of its subtitles,
 * so it is only known (and only then shown) when they are on this device.
 */
export function TitleLevel({ providerId, catalogId, episode, profile, t }: TitleLevelProps) {
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const season = episode?.season;
  const number = episode?.number;
  useEffect(() => {
    let live = true;
    setTrack(null);
    storedTrackOf({ providerId, catalogId, season, number }).then(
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
  const { difficulty } = useTrackLevel(track, profile.cefr);
  return difficulty ? <DifficultyBadge difficulty={difficulty} t={t} /> : null;
}

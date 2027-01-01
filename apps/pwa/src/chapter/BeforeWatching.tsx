import type { Profile, StoredTrack } from "@lumiglot/core";
import { levelFor } from "../data/level";
import type { Translate } from "../i18n/i18n";
import { DifficultyBadge } from "../player/DifficultyBadge";
import { useTrackLevel } from "./useTrackLevel";

interface Props {
  track: StoredTrack;
  profile: Profile;
  onPrepare: () => void;
  t: Translate;
}

/** With the subtitles chosen and the film not started: is it for my level, and learn its words first. */
export function BeforeWatching({ track, profile, onPrepare, t }: Props) {
  const { pack, difficulty } = useTrackLevel(track, levelFor(profile, track.lang));
  if (pack === null) return null;
  return (
    <>
      {difficulty && <DifficultyBadge difficulty={difficulty} t={t} />}
      <button type="button" onClick={onPrepare}>
        {t("prepare.open")}
      </button>
    </>
  );
}

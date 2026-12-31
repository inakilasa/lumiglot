import type { StoredTrack } from "@lumiglot/core";
import { type CefrLevel, trackDifficulty } from "@lumiglot/nlp";
import { useMemo } from "react";
import { useHardWords } from "../player/useHardWords";

/** How hard these subtitles are for the learner; undefined while loading, or when it cannot be told. */
export function useTrackLevel(track: Pick<StoredTrack, "lang" | "cues">, level: CefrLevel) {
  const { pack, isHard } = useHardWords(track.lang, level);
  const difficulty = useMemo(
    () => (pack === null ? undefined : trackDifficulty(track.cues, pack, isHard)),
    [track.cues, pack, isHard],
  );
  return { pack, difficulty };
}

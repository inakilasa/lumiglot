import type { Cue, StoredTrack } from "@lumiglot/core";
import type { TvGroup, TvTrackKind } from "@lumiglot/subtitles";

/** Original cues with the lines of the learner's language that belong to them. */
export function groupsFromTrack(track: StoredTrack, kind: TvTrackKind): TvGroup[] {
  if (kind !== "dual" || !track.native)
    return track.cues.map((cue) => ({ cues: [cue], native: [] }));
  const byId = new Map<string, Cue>(track.cues.map((cue) => [cue.id, cue]));
  const used = new Set<string>();
  const groups: TvGroup[] = [];
  for (const line of track.native.lines) {
    const cues = line.primaryIds.flatMap((id) => {
      const cue = byId.get(id);
      if (cue) used.add(id);
      return cue ? [cue] : [];
    });
    if (cues.length > 0) groups.push({ cues, native: line.native });
  }
  for (const cue of track.cues) if (!used.has(cue.id)) groups.push({ cues: [cue], native: [] });
  return groups;
}

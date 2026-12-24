import type { SubtitleCandidate } from "@lumiglot/core";
// Real steps for the automatic pick: the same flow functions the manual path uses.
import type { AutoDeps } from "./auto-pick";
import { fetchTrack, findStoredTrack, findTracks, type Selection, storeFetched } from "./flow";
import type { Run } from "./runner";

export function realDeps(
  run: Pick<Run, "signal" | "isCurrent">,
  onDownload?: (candidate: SubtitleCandidate) => void,
): AutoDeps {
  return {
    search: (selection, lang) => findTracks(selection, lang, run.signal),
    findStored: findStoredTrack,
    fetchTrack: (candidate) => fetchTrack(candidate, run.signal),
    store: storeFetched,
    isCurrent: run.isCurrent,
    ...(onDownload ? { onDownload } : {}),
  };
}

/** One key per film or episode: the unit the download budget and the remembered choice belong to. */
export function titleKey({ details, episode }: Selection): string {
  const base = `${details.kind}:${details.id}`;
  return episode ? `${base}:${episode.season}:${episode.number}` : base;
}

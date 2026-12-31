// Turning what the learner opened into a history entry and back (M7d-T2). Pure; no storage, no network.
import type {
  CatalogDetails,
  CatalogEpisode,
  HistoryEntry,
  HistoryInput,
  StoredTrack,
  SubtitleCandidate,
} from "@lumiglot/core";
import type { Selection } from "../watch/flow";
import type { WatchContext } from "../watch/search-state";

const MAX_POSITION_OFFER_GAP_MS = 120_000;
const MIN_POSITION_OFFER_MS = 30_000;

/** What to store when the player opens `track` for `context` (no context: an own file). */
export function entryInput(
  track: StoredTrack,
  context: WatchContext | null,
  positionMs?: number,
): HistoryInput {
  const base = { lang: track.lang, trackId: track.id };
  const position = positionMs === undefined ? {} : { positionMs };
  if (!context)
    return { ...base, kind: "file", title: track.title ?? track.source.ref, ...position };
  const { details, episode } = context.selection;
  return {
    ...base,
    kind: details.kind,
    providerId: details.providerId,
    catalogId: details.id,
    title: details.title,
    ...(details.poster ? { poster: details.poster } : {}),
    ...(details.imdbId ? { imdbId: details.imdbId } : {}),
    ...(details.year ? { year: details.year } : {}),
    ...(details.runtimeMin ? { runtimeMin: details.runtimeMin } : {}),
    ...(details.seasons ? { seasons: details.seasons.slice(0, 200) } : {}),
    ...(episode ? { episode: { ...episode } } : {}),
    ...(context.candidate ? { candidate: { ...context.candidate } } : {}),
    ...position,
  };
}

/** The selection the watch flow needs to search again for the title already known. */
export function selectionOf(entry: HistoryEntry): Selection {
  const details: CatalogDetails = {
    providerId: entry.providerId ?? "local",
    id: entry.catalogId ?? "file",
    kind: entry.kind === "series" ? "series" : "movie",
    title: entry.title,
    ...(entry.poster ? { poster: entry.poster } : {}),
    ...(entry.year ? { year: entry.year } : {}),
    ...(entry.imdbId ? { imdbId: entry.imdbId } : {}),
    ...(entry.runtimeMin ? { runtimeMin: entry.runtimeMin } : {}),
    ...(entry.seasons ? { seasons: entry.seasons } : {}),
  };
  const stored = entry.episode;
  if (!stored) return { details };
  const episode: CatalogEpisode = {
    season: stored.season,
    number: stored.number,
    title: stored.title,
    ...(stored.runtimeMin ? { runtimeMin: stored.runtimeMin } : {}),
  };
  return { details, episode };
}

export function candidateOf(entry: HistoryEntry): SubtitleCandidate | null {
  const c = entry.candidate;
  if (!c) return null;
  return {
    providerId: c.providerId,
    id: c.id,
    lang: c.lang,
    release: c.release,
    format: c.format,
    ...(c.fps !== undefined ? { fps: c.fps } : {}),
    ...(c.downloads !== undefined ? { downloads: c.downloads } : {}),
    ...(c.rating !== undefined ? { rating: c.rating } : {}),
    ...(c.hearingImpaired !== undefined ? { hearingImpaired: c.hearingImpaired } : {}),
  };
}

/** "S01E03" */
export const episodeCode = (season: number, number: number) =>
  `S${String(season).padStart(2, "0")}E${String(number).padStart(2, "0")}`;

/**
 * A saved position worth offering: at least 30 s in, and not at the very end when the length is known
 * (a finished film starts again from the beginning). Absent when it was never known.
 */
export function offeredPosition(entry: HistoryEntry): number | undefined {
  const at = entry.positionMs;
  if (at === undefined || at < MIN_POSITION_OFFER_MS) return undefined;
  const runtimeMin = entry.episode?.runtimeMin ?? entry.runtimeMin;
  if (runtimeMin && at > runtimeMin * 60_000 - MAX_POSITION_OFFER_GAP_MS) return undefined;
  return at;
}

export interface EpisodeRef {
  season: number;
  number: number;
}

/**
 * The episode after the one last opened, when the stored season list says it exists: the next one
 * in the season, else the first of the next season that has episodes. Null when it cannot be known.
 */
export function nextEpisodeRef(entry: HistoryEntry): EpisodeRef | null {
  const { episode, seasons } = entry;
  if (entry.kind !== "series" || !episode || !seasons) return null;
  const count = seasons.find((s) => s.number === episode.season)?.episodeCount;
  if (count === undefined) return null; // the current season is not in the list: cannot know
  if (episode.number < count) return { season: episode.season, number: episode.number + 1 };
  const later = seasons
    .filter((s) => s.number > episode.season && s.episodeCount > 0)
    .sort((a, b) => a.number - b.number)[0];
  return later ? { season: later.number, number: 1 } : null;
}

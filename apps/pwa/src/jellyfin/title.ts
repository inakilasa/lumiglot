// The film Jellyfin plays → the title step (ADR-0017 §7): with its TMDB id when the server has
// one, else by name in the catalog. Null when no clear match (the search box is filled instead).
import { loadDetails, loadEpisodes, type Selection, searchTitles } from "../watch/flow";
import type { PlayingItem } from "./sessions";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function seriesSelection(item: PlayingItem): Promise<Selection | null> {
  if (!item.seriesName || item.season === undefined || item.episode === undefined) return null;
  const found = (await searchTitles(item.seriesName)).filter(
    (candidate) => candidate.kind === "series" && same(candidate.title, item.seriesName ?? ""),
  );
  const [only] = found;
  if (!only || found.length !== 1) return null;
  const details = await loadDetails(only);
  const episode = (await loadEpisodes(details.id, item.season)).find(
    (e) => e.number === item.episode,
  );
  return episode ? { details, episode } : null;
}

async function movieSelection(item: PlayingItem): Promise<Selection | null> {
  if (item.tmdbId) {
    const known = { providerId: "tmdb", id: item.tmdbId, kind: "movie" as const, title: item.name };
    return { details: await loadDetails(known) };
  }
  const found = (await searchTitles(item.name)).filter(
    (candidate) =>
      candidate.kind === "movie" &&
      same(candidate.title, item.name) &&
      (item.year === undefined || candidate.year === item.year),
  );
  const [only] = found;
  return only && found.length === 1 ? { details: await loadDetails(only) } : null;
}

export async function selectionForItem(item: PlayingItem): Promise<Selection | null> {
  try {
    return item.kind === "episode" ? await seriesSelection(item) : await movieSelection(item);
  } catch {
    return null; // no catalog key, offline, or the catalog has no such title
  }
}

/** What to type in the search box when no clear match was found. */
export function searchTextFor(item: PlayingItem): string {
  return item.kind === "episode" && item.seriesName ? item.seriesName : item.name;
}

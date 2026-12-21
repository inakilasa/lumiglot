// Non-UI steps of the "find what I'm watching" flow: catalog → episode → subtitle track → saved.
import {
  type CatalogDetails,
  type CatalogEpisode,
  type CatalogItem,
  type Cue,
  ProviderError,
  type RankedCandidate,
  rankCandidates,
  type StoredTrack,
  type SubtitleCandidate,
  type SubtitleQuery,
  trackSchema,
} from "@lumiglot/core";
import { readSubtitleUpload, UploadError, type UploadLike } from "@lumiglot/providers";
import { parseSubtitles, SubtitleParseError } from "@lumiglot/subtitles";
import { sha256Hex, studyDb } from "../data/db";
import type { MessageKey } from "../i18n/i18n";
import {
  contextFor,
  dropTokenIfExpired,
  errorMessage,
  openSubtitles,
  tmdbProvider,
} from "../settings/access";

export interface Selection {
  details: CatalogDetails;
  episode?: CatalogEpisode;
}

export const SUBTITLE_LANGS = ["en", "es", "fr", "de", "it", "pt"] as const;
const MAX_CANDIDATES = 15;
const MAX_TITLE_CHARS = 500;

/** The provider answered but has no subtitles for this title and language. */
export class NoTrackFound extends Error {
  constructor() {
    super("no subtitle track found");
    this.name = "NoTrackFound";
  }
}

export async function searchTitles(query: string): Promise<CatalogItem[]> {
  return tmdbProvider.search(query, await contextFor(tmdbProvider));
}

export async function loadDetails(item: CatalogItem): Promise<CatalogDetails> {
  return tmdbProvider.details(item, await contextFor(tmdbProvider));
}

export async function loadEpisodes(seriesId: string, season: number): Promise<CatalogEpisode[]> {
  return tmdbProvider.episodes(seriesId, season, await contextFor(tmdbProvider));
}

export function selectionTitle({ details, episode }: Selection): string {
  if (!episode) return details.year ? `${details.title} (${details.year})` : details.title;
  const code = `S${String(episode.season).padStart(2, "0")}E${String(episode.number).padStart(2, "0")}`;
  return `${details.title} · ${code} · ${episode.title}`;
}

/** Prefer the IMDb id, then the TMDB id, then the title; episodes add season/episode. */
export function trackQuery({ details, episode }: Selection, lang: string): SubtitleQuery {
  const tmdbId = /^[1-9]\d{0,9}$/.test(details.id) ? Number(details.id) : undefined;
  const id = details.imdbId
    ? { imdbId: details.imdbId }
    : tmdbId !== undefined
      ? { tmdbId }
      : { title: details.title };
  return { lang, ...id, ...(episode ? { season: episode.season, episode: episode.number } : {}) };
}

export async function findTracks(selection: Selection, lang: string): Promise<RankedCandidate[]> {
  const candidates = await dropTokenIfExpired(async () =>
    openSubtitles.search(trackQuery(selection, lang), await contextFor(openSubtitles)),
  );
  return rankCandidates(candidates).slice(0, MAX_CANDIDATES);
}

async function saveTrack(lang: string, source: StoredTrack["source"], title: string, cues: Cue[]) {
  const id = await sha256Hex(
    `${lang}\n${cues.map((c) => `${c.startMs}|${c.endMs}|${c.text}`).join("\n")}`,
  );
  const shortTitle = Array.from(title).slice(0, MAX_TITLE_CHARS).join("");
  const track = trackSchema.parse({
    id,
    lang,
    source,
    title: shortTitle,
    cues,
    createdAt: Date.now(),
  });
  // Same content hash = same track: keep the native-language track already aligned to it.
  const existing = await studyDb().tracks.get(id);
  const kept = existing?.native ? { ...track, native: existing.native } : track;
  await studyDb().tracks.put(kept);
  return kept;
}

export async function downloadTrack(selection: Selection, candidate: SubtitleCandidate) {
  const text = await dropTokenIfExpired(async () =>
    openSubtitles.download(candidate, await contextFor(openSubtitles)),
  );
  const { cues } = parseSubtitles(text);
  const source = { provider: candidate.providerId, ref: candidate.id };
  return saveTrack(candidate.lang, source, selectionTitle(selection), cues);
}

export async function uploadTrack(file: UploadLike, fallbackLang: string, title: string) {
  const track = await readSubtitleUpload(file);
  return saveTrack(
    track.lang ?? fallbackLang,
    { provider: "manual", ref: track.fileName },
    title,
    track.cues,
  );
}

/**
 * Technical detail safe to show and to paste in a bug report: ProviderError messages never
 * contain keys, query strings or bodies (see core/providers/errors.ts).
 */
export function flowErrorDetail(error: unknown): string | null {
  if (error instanceof ProviderError) return error.message;
  if (error instanceof UploadError || error instanceof SubtitleParseError) return error.code;
  return error instanceof Error ? error.name : null;
}

export function flowError(error: unknown): MessageKey {
  if (error instanceof NoTrackFound) return "watch.track.none";
  if (error instanceof UploadError) {
    return error.code === "too-large" ? "watch.error.tooLarge" : "watch.error.fileType";
  }
  if (error instanceof SubtitleParseError) {
    return error.code === "no-cues" ? "watch.error.badFile" : "watch.error.tooLarge";
  }
  // A track that fails our own schema came from a malformed file.
  if (error instanceof Error && error.name === "ZodError") return "watch.error.badFile";
  if (error instanceof ProviderError && error.code === "missing-key") return "watch.error.needKeys";
  if (
    error instanceof ProviderError &&
    error.providerId === "opensubtitles" &&
    error.status === 406
  )
    return "watch.error.quota";
  return errorMessage(error);
}

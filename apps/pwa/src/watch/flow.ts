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
import { catalogLanguage } from "./catalog-language";
import { searchCache } from "./search-cache";

export interface Selection {
  details: CatalogDetails;
  episode?: CatalogEpisode;
}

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
  return (await tmdbProvider.search(query, await contextFor(tmdbProvider))).items;
}

/** `locale`: the interface language, for titles and texts (English when absent). */
export async function loadDetails(item: CatalogItem, locale?: string): Promise<CatalogDetails> {
  const language = catalogLanguage(locale);
  return tmdbProvider.details(item, await contextFor(tmdbProvider), { language });
}

export async function loadEpisodes(
  seriesId: string,
  season: number,
  locale?: string,
): Promise<CatalogEpisode[]> {
  const language = catalogLanguage(locale);
  return tmdbProvider.episodes(seriesId, season, await contextFor(tmdbProvider), { language });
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

/** One search per title and language per session: the cache answers when the learner goes back. */
export function searchKey(selection: Selection, lang: string): string {
  return JSON.stringify(trackQuery(selection, lang));
}

export async function findTracks(
  selection: Selection,
  lang: string,
  signal?: AbortSignal,
): Promise<RankedCandidate[]> {
  const key = searchKey(selection, lang);
  const cached = searchCache.get(key);
  if (cached) return cached;
  const candidates = await dropTokenIfExpired(async () =>
    openSubtitles.search(trackQuery(selection, lang), await contextFor(openSubtitles, signal)),
  );
  const ranked = rankCandidates(candidates).slice(0, MAX_CANDIDATES);
  // An empty answer is not kept: the learner may fix a key or log in and try again.
  if (ranked.length > 0) searchCache.set(key, ranked);
  return ranked;
}

/** A track already saved from this very provider file: no need to download it (and spend quota) again. */
export async function findStoredTrack(
  candidate: SubtitleCandidate,
): Promise<StoredTrack | undefined> {
  const rows = await studyDb().tracks.where("lang").equals(candidate.lang).toArray();
  const match = rows.find(
    (row) => row.source.provider === candidate.providerId && row.source.ref === candidate.id,
  );
  const parsed = trackSchema.safeParse(match);
  return parsed.success ? parsed.data : undefined;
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

/** Cues fetched from the provider but not stored yet: the caller may still decide to drop them. */
export interface FetchedTrack {
  lang: string;
  source: StoredTrack["source"];
  cues: Cue[];
}

export async function fetchTrack(
  candidate: SubtitleCandidate,
  signal?: AbortSignal,
): Promise<FetchedTrack> {
  const text = await dropTokenIfExpired(async () =>
    openSubtitles.download(candidate, await contextFor(openSubtitles, signal)),
  );
  const { cues } = parseSubtitles(text);
  return {
    lang: candidate.lang,
    source: { provider: candidate.providerId, ref: candidate.id },
    cues,
  };
}

export function storeFetched(selection: Selection, fetched: FetchedTrack) {
  return saveTrack(fetched.lang, fetched.source, selectionTitle(selection), fetched.cues);
}

export async function downloadTrack(selection: Selection, candidate: SubtitleCandidate) {
  return storeFetched(selection, await fetchTrack(candidate));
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

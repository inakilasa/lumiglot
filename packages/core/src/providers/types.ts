import type { ZodType } from "zod";

/** Minimal fetch shape (browser fetch satisfies it); injected so core never uses globals. */
export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    signal: AbortSignal;
    redirect: "error";
  },
) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  body: ReadableStream<Uint8Array> | null;
}>;

export interface ProviderRequest {
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  /** Lower than the context default when the provider knows responses are small. */
  maxBytes?: number;
}

/** Everything a provider may use: HTTPS to its own hosts only, its own secrets, a rate limit. */
export interface ProviderCtx {
  /** User-supplied key for this provider; throws ProviderError("missing-key") when absent. */
  getSecret(name: string): string;
  /** Same scoping as getSecret, for keys the user may leave empty (e.g. a login token). */
  getOptionalSecret(name: string): string | undefined;
  requestText(request: ProviderRequest): Promise<string>;
  /** Parses JSON and validates it; anything unexpected is ProviderError("invalid-response"). */
  requestJson<T>(request: ProviderRequest, schema: ZodType<T>): Promise<T>;
}

export interface ProviderInfo {
  id: string;
  displayName: string;
  /** Exact hostnames the provider may call (HTTPS only). */
  hosts: readonly string[];
  /** Secret names the user must supply (e.g. ["apiKey"]); empty when none. */
  secrets: readonly string[];
  /** Terms of use the project checked (docs/PROVIDERS.md). */
  termsUrl: string;
}

export interface SubtitleQuery {
  lang: string;
  /** For episodes (season/episode set) this is the series' id, not the episode's. */
  imdbId?: string;
  /** For episodes (season/episode set) this is the series' id, not the episode's. */
  tmdbId?: number;
  title?: string;
  season?: number;
  episode?: number;
}

export interface SubtitleCandidate {
  providerId: string;
  id: string;
  lang: string;
  release: string;
  format: "srt" | "vtt";
  fps?: number;
  downloads?: number;
  rating?: number;
  hearingImpaired?: boolean;
}

export interface SubtitleProvider extends ProviderInfo {
  search(query: SubtitleQuery, ctx: ProviderCtx): Promise<SubtitleCandidate[]>;
  /** Raw SRT/VTT text, size-limited by the context. Parse it with @lumiglot/subtitles. */
  download(candidate: SubtitleCandidate, ctx: ProviderCtx): Promise<string>;
}

export interface CatalogItem {
  providerId: string;
  id: string;
  kind: "movie" | "series";
  /** In the language asked for, when the catalog has it. */
  title: string;
  year?: number;
  /** Only when it differs from `title`. */
  originalTitle?: string;
  /** Image path within the catalog's own image service (never a full address). */
  poster?: string;
  /** 0 to 10; absent while there are too few votes. */
  rating?: number;
}

export interface CatalogDetails extends CatalogItem {
  imdbId?: string;
  overview?: string;
  /** Genre names, in the language asked for. */
  genres?: string[];
  /** Wide picture; same kind of path as `poster`. */
  backdrop?: string;
  runtimeMin?: number;
  seasons?: { number: number; episodeCount: number }[];
}

export interface CatalogEpisode {
  season: number;
  number: number;
  title: string;
  runtimeMin?: number;
  overview?: string;
  /** A frame of the episode; same kind of path as `poster`. */
  still?: string;
}

export const CATALOG_GENRES = [
  "comedy",
  "drama",
  "action",
  "crime",
  "animation",
  "scifi",
  "family",
  "mystery",
  "documentary",
  "romance",
  "thriller",
  "horror",
] as const;
export type CatalogGenre = (typeof CATALOG_GENRES)[number];
export type CatalogKind = CatalogItem["kind"];

/** A part of the catalog to look through, page by page. */
export interface CatalogList {
  /** "trending": this week; "popular" and "rated" take the filters below. */
  sort: "trending" | "popular" | "rated";
  /** Absent: films and series together. */
  kind?: CatalogKind;
  genre?: CatalogGenre;
  /** Only titles made in this language (ISO 639-1). */
  originalLang?: string;
}

export interface CatalogPage {
  items: CatalogItem[];
  hasMore: boolean;
}

export interface CatalogOptions {
  /** Language of titles, texts and posters, e.g. "es-ES"; English by default. */
  language?: string;
  /** From 1. */
  page?: number;
}

export interface CatalogProvider extends ProviderInfo {
  browse(list: CatalogList, ctx: ProviderCtx, options?: CatalogOptions): Promise<CatalogPage>;
  search(
    query: string,
    ctx: ProviderCtx,
    options?: CatalogOptions & { kind?: CatalogKind },
  ): Promise<CatalogPage>;
  details(
    item: Pick<CatalogItem, "id" | "kind">,
    ctx: ProviderCtx,
    options?: Pick<CatalogOptions, "language">,
  ): Promise<CatalogDetails>;
  episodes(
    seriesId: string,
    season: number,
    ctx: ProviderCtx,
    options?: Pick<CatalogOptions, "language">,
  ): Promise<CatalogEpisode[]>;
}

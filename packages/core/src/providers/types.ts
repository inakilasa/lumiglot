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
  title: string;
  year?: number;
}

export interface CatalogDetails extends CatalogItem {
  imdbId?: string;
  runtimeMin?: number;
  seasons?: { number: number; episodeCount: number }[];
}

export interface CatalogEpisode {
  season: number;
  number: number;
  title: string;
  runtimeMin?: number;
}

export interface CatalogProvider extends ProviderInfo {
  search(query: string, ctx: ProviderCtx): Promise<CatalogItem[]>;
  details(item: Pick<CatalogItem, "id" | "kind">, ctx: ProviderCtx): Promise<CatalogDetails>;
  episodes(seriesId: string, season: number, ctx: ProviderCtx): Promise<CatalogEpisode[]>;
}

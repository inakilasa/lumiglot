// Relay policy (ADR-0002). Changing hosts, paths or origins needs a security review.

export interface RelayConfig {
  /** Browser origins allowed to call the relay (exact match). */
  allowedOrigins: readonly string[];
  /** App identification required by OpenSubtitles. */
  userAgent: string;
  maxRequestBytes: number;
  maxResponseBytes: number;
  timeoutMs: number;
}

export const defaultConfig: RelayConfig = {
  allowedOrigins: ["https://inakilasa.github.io", "http://localhost:4173", "http://localhost:5173"],
  userAgent: "Lumiglot v0.1",
  maxRequestBytes: 4 * 1024,
  maxResponseBytes: 2 * 1024 * 1024,
  timeoutMs: 15_000,
};

export const OPENSUBTITLES_API = "https://api.opensubtitles.com/api/v1/";

/** Download links returned by the API live on these domains (https only). */
export const FILE_HOST_SUFFIXES: readonly string[] = [".opensubtitles.com", ".opensubtitles.org"];

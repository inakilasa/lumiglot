// Relay policy (ADR-0002). Changing hosts, paths or origins needs a security review.

export interface RelayConfig {
  /** Browser origins allowed to call the relay (exact match). */
  allowedOrigins: readonly string[];
  /** App identification required by OpenSubtitles. */
  userAgent: string;
  maxRequestBytes: number;
  maxResponseBytes: number;
  timeoutMs: number;
  /** Linked-devices rooms (ADR-0009). `false` turns them off without touching subtitles. */
  roomsEnabled: boolean;
  /** Origins allowed to open a room (checked on the WebSocket upgrade, exact match). */
  linkOrigins: readonly string[];
}

const APP_ORIGINS = [
  "https://inakilasa.github.io",
  "http://localhost:4173",
  "http://localhost:5173",
];

/**
 * Browser extension origins allowed to open a room (M8-T5a, ADR-0009 addendum). Chrome: the id fixed
 * by the manifest `key` (apps/extension/src/link/extension-key.ts). The Chrome Web Store id is added
 * here when the extension is first uploaded (M8-T7). Firefox gives each install a random
 * `moz-extension://` origin: not allowed for now (no rule found that keeps strangers out).
 */
export const LINK_EXTENSION_ORIGINS: readonly string[] = [
  "chrome-extension://jnnnefjhadaeellfmpclbhnncjoeepgb",
];

export const defaultConfig: RelayConfig = {
  allowedOrigins: APP_ORIGINS,
  userAgent: "Lumiglot v0.1",
  maxRequestBytes: 4 * 1024,
  maxResponseBytes: 2 * 1024 * 1024,
  timeoutMs: 15_000,
  roomsEnabled: true,
  linkOrigins: [...APP_ORIGINS, ...LINK_EXTENSION_ORIGINS],
};

export const OPENSUBTITLES_API = "https://api.opensubtitles.com/api/v1/";

/** Download links returned by the API live on these domains (https only). */
export const FILE_HOST_SUFFIXES: readonly string[] = [".opensubtitles.com", ".opensubtitles.org"];

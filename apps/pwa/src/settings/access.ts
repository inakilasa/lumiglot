// Bridges the settings screen to providers: key storage, a ProviderCtx per call, error → message.
import {
  createProviderContext,
  type KeyStore,
  KeyStoreError,
  openKeyStore,
  ProviderError,
  type ProviderInfo,
} from "@lumiglot/core";
import { createOpenSubtitlesProvider, tmdbProvider, tokenExpiry } from "@lumiglot/providers";
import type { MessageKey } from "../i18n/i18n";

export const openSubtitles = createOpenSubtitlesProvider();
export { tmdbProvider };

let store: KeyStore | undefined;
export function keyStore(): KeyStore {
  store ??= openKeyStore({ indexedDB, IDBKeyRange });
  return store;
}

/** `signal` lets the learner cancel a slow step: it ends the request together with the context's own timeout. */
export async function contextFor(provider: ProviderInfo, signal?: AbortSignal) {
  const secrets = await keyStore().load(provider.id);
  return createProviderContext({
    provider,
    fetch: (url, init) =>
      fetch(url, signal ? { ...init, signal: combine(init?.signal, signal) } : init),
    readSecret: (name) => secrets[name],
  });
}

function combine(own: AbortSignal | null | undefined, outer: AbortSignal): AbortSignal {
  return own && "any" in AbortSignal ? AbortSignal.any([own, outer]) : (own ?? outer);
}

export async function testTmdb(): Promise<void> {
  await tmdbProvider.search("matrix", await contextFor(tmdbProvider));
}

export async function testOpenSubtitles(): Promise<void> {
  await openSubtitles.search({ lang: "en", imdbId: "tt0133093" }, await contextFor(openSubtitles));
}

export async function loginOpenSubtitles(username: string, password: string): Promise<void> {
  const token = await openSubtitles.login({ username, password }, await contextFor(openSubtitles));
  await keyStore().save(openSubtitles.id, "loginToken", token);
}

export interface OpenSubtitlesSession {
  loggedIn: boolean;
  /** Epoch ms from the token's own `exp`, when readable. */
  expiresAt?: number;
}

export async function openSubtitlesSession(): Promise<OpenSubtitlesSession> {
  const token = (await keyStore().load(openSubtitles.id)).loginToken;
  if (token === undefined) return { loggedIn: false };
  const expiresAt = tokenExpiry(token);
  return expiresAt === undefined ? { loggedIn: true } : { loggedIn: true, expiresAt };
}

/** Runs a provider call; if OpenSubtitles says the login expired, forgets the token so it is not sent again. */
export async function dropTokenIfExpired<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ProviderError && error.code === "session-expired") {
      await keyStore()
        .remove(openSubtitles.id, "loginToken")
        .catch(() => undefined);
    }
    throw error;
  }
}

/** User-facing message for any failure; never includes the error's own text. */
export function errorMessage(error: unknown): MessageKey {
  if (error instanceof KeyStoreError) return "settings.error.invalidKey";
  if (!(error instanceof ProviderError)) return "settings.error.generic";
  if (error.status !== undefined && error.status >= 500) return "settings.error.service";
  switch (error.code) {
    case "missing-key":
      return "settings.error.missingKey";
    case "unauthorized":
      return "settings.error.unauthorized";
    case "session-expired":
      return "settings.error.sessionExpired";
    case "rate-limited":
      return "settings.error.rateLimited";
    case "timeout":
    case "network":
      return "settings.error.network";
    default:
      return "settings.error.generic";
  }
}

/** Whether the catalog can be asked: the learner's own key is on this device. */
export async function hasCatalogKey(): Promise<boolean> {
  try {
    return (await keyStore().status(tmdbProvider.id)).length > 0;
  } catch {
    return false;
  }
}

// The app's Jellyfin connection (ADR-0017 §3): loaded once, shared by settings, watch and player.
import { useSyncExternalStore } from "react";
import { keyStore } from "../settings/access";
import { type JellyfinApi, jellyfinApi } from "./api";
import { sharedBridge } from "./bridge-client";
import {
  authFor,
  type Connection,
  forgetConnection,
  loadConnection,
  saveConnection,
} from "./connection";

export const ALLOW_LOCAL_HTTP = import.meta.env.VITE_JELLYFIN_TEST === "1";

/** `undefined` while loading, `null` when not connected. */
let current: Connection | null | undefined;
const listeners = new Set<() => void>();
let loadStarted = false;

function publish(next: Connection | null) {
  current = next;
  for (const listener of listeners) listener();
}

function storage() {
  return globalThis.localStorage;
}

function ensureLoaded() {
  if (loadStarted) return;
  loadStarted = true;
  void loadConnection(storage(), keyStore(), ALLOW_LOCAL_HTTP).then(publish, () => publish(null));
}

export function useJellyfinConnection(): Connection | null | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      ensureLoaded();
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

/** An API for a server, with or without a token (Quick Connect runs without one). */
export async function apiFor(base: string, deviceId: string, token?: string): Promise<JellyfinApi> {
  return jellyfinApi(await sharedBridge(), base, authFor(deviceId, token));
}

export async function rememberConnection(connection: Connection): Promise<void> {
  await saveConnection(storage(), keyStore(), connection);
  publish(connection);
}

/**
 * Revokes the token on the server (deletes this device there), then forgets it here even when
 * the server cannot be reached. Returns whether the server confirmed.
 */
export async function disconnect(connection: Connection): Promise<boolean> {
  let revoked = false;
  try {
    await (await apiFor(connection.base, connection.deviceId, connection.token)).logout();
    revoked = true;
  } catch {
    revoked = false;
  }
  await forgetConnection(storage(), keyStore());
  publish(null);
  return revoked;
}

/** The server said this connection's token is no longer valid: forget it here (only if still current). */
export async function dropRevokedConnection(revoked: Connection): Promise<void> {
  if (current?.token !== revoked.token) return;
  await forgetConnection(storage(), keyStore()).catch(() => undefined);
  if (current?.token === revoked.token) publish(null);
}

/** Lumiglot inside someone else's frame: Jellyfin is not offered (ADR-0017 §2, nonce + top check). */
export function isFramed(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

/** After "delete all keys": read the stored connection again (the token is gone). */
export function reloadConnection(): void {
  loadStarted = false;
  ensureLoaded();
}

/**
 * Before "delete all keys": end the Jellyfin session on the server too. Null when there was no
 * connection; false when the server could not be told (it is forgotten here anyway).
 */
export async function disconnectStored(): Promise<boolean | null> {
  const stored = await loadConnection(storage(), keyStore(), ALLOW_LOCAL_HTTP).catch(() => null);
  return stored ? disconnect(stored) : null;
}

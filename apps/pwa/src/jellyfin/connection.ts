// The Jellyfin connection on this device only (ADR-0017 §3): the token in the keys database
// (never in backups), the rest in localStorage. Stored values are untrusted: anything invalid
// counts as "not connected".
import type { KeyStore } from "@lumiglot/core";
import { z } from "zod";
import type { KeyValueStore } from "../link/link-store";
import type { BridgeAuth } from "./protocol";
import { normaliseServerUrl } from "./server-url";

const KEY = "lumiglot.jellyfin";
export const PROVIDER = "jellyfin";
const TOKEN = "accessToken";
export const CLIENT_VERSION = "0.1.0";
export const DEVICE_LABEL = "Lumiglot";

const StoredConnection = z.strictObject({
  v: z.literal(1),
  base: z.string().max(300),
  userId: z.string().regex(/^[0-9a-fA-F-]{32,36}$/),
  serverName: z.string().max(100),
  deviceId: z.string().regex(/^[a-z0-9]{16,64}$/),
});
export type StoredConnection = z.infer<typeof StoredConnection>;

export interface Connection extends StoredConnection {
  token: string;
}

/** A fresh random device id: Jellyfin keys a token by it, so each connection gets its own. */
export function newDeviceId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function authFor(deviceId: string, token?: string): BridgeAuth {
  return { deviceId, device: DEVICE_LABEL, version: CLIENT_VERSION, ...(token ? { token } : {}) };
}

function readStored(store: KeyValueStore, allowLocalHttp: boolean): StoredConnection | null {
  let raw: unknown;
  try {
    raw = JSON.parse(store.getItem(KEY) ?? "null");
  } catch {
    raw = null;
  }
  const parsed = StoredConnection.safeParse(raw);
  const url = parsed.success ? normaliseServerUrl(parsed.data.base, allowLocalHttp) : null;
  if (parsed.success && url?.ok && url.url === parsed.data.base) return parsed.data;
  if (raw !== null) store.removeItem(KEY);
  return null;
}

export async function loadConnection(
  store: KeyValueStore,
  keys: KeyStore,
  allowLocalHttp: boolean,
): Promise<Connection | null> {
  const stored = readStored(store, allowLocalHttp);
  if (!stored) return null;
  const token = (await keys.load(PROVIDER))[TOKEN];
  if (!token) {
    store.removeItem(KEY);
    return null;
  }
  return { ...stored, token };
}

export async function saveConnection(
  store: KeyValueStore,
  keys: KeyStore,
  connection: Connection,
): Promise<void> {
  const { token, ...rest } = connection;
  await keys.save(PROVIDER, TOKEN, token);
  store.setItem(KEY, JSON.stringify(StoredConnection.parse(rest)));
}

export async function forgetConnection(store: KeyValueStore, keys: KeyStore): Promise<void> {
  store.removeItem(KEY);
  await keys.remove(PROVIDER, TOKEN);
}

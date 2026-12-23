import { z } from "zod";

/**
 * The link of this device, on this device only (localStorage). The secret at rest is readable
 * by anyone (or any code on this origin) with the unlocked device: the same as the rest of the
 * app's local data. It can only join the user's own room on the relay, where frames are end to
 * end encrypted with it. Unlinking deletes it. Stored values are untrusted: anything that does
 * not validate counts as "not linked" and is removed.
 */
const KEY = "lumiglot.link";
const ID = /^[A-Za-z0-9_-]{22}$/;
export const MAX_LABEL = 40;
const MAX_KNOWN = 8;

const KnownDevice = z.strictObject({
  id: z.string().regex(ID),
  label: z.string().max(MAX_LABEL),
  lastSeen: z.number().int().nonnegative(),
});
export type KnownDevice = z.infer<typeof KnownDevice>;

const StoredLink = z.strictObject({
  v: z.literal(1),
  secret: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  deviceId: z.string().regex(ID),
  label: z.string().min(1).max(MAX_LABEL),
  pairedAt: z.number().int().nonnegative(),
  devices: z.array(KnownDevice).max(MAX_KNOWN),
});
export type StoredLink = z.infer<typeof StoredLink>;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage blocked: the app simply is not linked
  }
}

export function loadLink(store: KeyValueStore | null = browserStore()): StoredLink | null {
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    if (raw === null) return null;
    const parsed = StoredLink.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // unreadable JSON: treated like an invalid value below
  }
  clearLink(store);
  return null;
}

/** False when it could not be stored (blocked storage, invalid value). */
export function saveLink(link: StoredLink, store: KeyValueStore | null = browserStore()): boolean {
  const checked = StoredLink.safeParse({ ...link, devices: recentFirst(link.devices) });
  if (!store || !checked.success) return false;
  try {
    store.setItem(KEY, JSON.stringify(checked.data));
    return true;
  } catch {
    return false;
  }
}

export function clearLink(store: KeyValueStore | null = browserStore()): void {
  try {
    store?.removeItem(KEY);
  } catch {
    // nothing else to do
  }
}

/** Keeps the most recently seen devices only. */
function recentFirst(devices: readonly KnownDevice[]): KnownDevice[] {
  return [...devices].sort((a, b) => b.lastSeen - a.lastSeen).slice(0, MAX_KNOWN);
}

/** Cuts a label to what the protocol accepts; blank → null. */
export function cleanLabel(text: string): string | null {
  const label = [...text.replace(/\s+/g, " ").trim()].slice(0, MAX_LABEL).join("");
  return label === "" ? null : label;
}

/** A first name for this device; the user can change it. */
export function defaultDeviceLabel(userAgent: string, maxTouchPoints: number): string {
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return "iPad";
  }
  if (/iPhone/.test(userAgent)) return "iPhone";
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? "Android phone" : "Android";
  if (/Macintosh/.test(userAgent)) return "Mac";
  if (/Windows/.test(userAgent)) return "Windows PC";
  if (/CrOS/.test(userAgent)) return "Chromebook";
  return /Linux/.test(userAgent) ? "Linux PC" : "Browser";
}

/** Known devices are written back at most this often while they stay connected. */
const SEEN_WRITE_MS = 60_000;

/** The link with the devices met in the room added or refreshed; null when nothing changed. */
export function rememberDevices(
  link: StoredLink,
  live: readonly { deviceId: string; label: string }[],
  now: number,
): StoredLink | null {
  let changed = false;
  const devices = [...link.devices];
  for (const peer of live) {
    const index = devices.findIndex((d) => d.id === peer.deviceId);
    const known = devices[index];
    if (known && known.label === peer.label && now - known.lastSeen < SEEN_WRITE_MS) continue;
    const entry = { id: peer.deviceId, label: peer.label, lastSeen: now };
    if (known) devices[index] = entry;
    else devices.push(entry);
    changed = true;
  }
  return changed ? { ...link, devices } : null;
}

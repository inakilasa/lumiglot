import { randomId, type TransportPort, webRandom } from "@lumiglot/link";
import { createRelayTransport } from "@lumiglot/link-relay";
import { currentLinkService, linkReady, setLinkService } from "./link-runtime";
import { LinkService, type LinkServiceDeps } from "./link-service";
import {
  clearLink,
  defaultDeviceLabel,
  type KeyValueStore,
  type StoredLink,
  saveLink,
} from "./link-store";

/** Only the e2e build sets it (a relay on this machine); otherwise the project relay. */
const RELAY_OVERRIDE = import.meta.env.VITE_LINK_RELAY_URL;

function browserStore(): KeyValueStore | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

const TAB_LOCK = "lumiglot-link";

/** Web Locks: the page that holds it is the only tab in the room. Absent = no check. */
function browserTabLock(): LinkServiceDeps["tabLock"] {
  if (typeof navigator === "undefined" || !navigator.locks) return undefined;
  const hold = (options: LockOptions, onLost: () => void) =>
    new Promise<(() => void) | null>((resolve) => {
      let held = false;
      navigator.locks
        .request(TAB_LOCK, options, (lock) => {
          if (!lock) return resolve(null);
          held = true;
          return new Promise<void>((release) => resolve(() => release()));
        })
        // A stolen lock rejects its holder's request: that is how this tab learns it lost it.
        .catch(() => (held ? onLost() : resolve(null)));
    });
  return {
    tryAcquire: (onLost) => hold({ ifAvailable: true }, onLost),
    acquire: (signal, onLost) => hold({ signal }, onLost),
    steal: (onLost) => hold({ steal: true }, onLost),
    contended: async () => {
      const state = await navigator.locks.query();
      return (state.pending ?? []).some((request) => request.name === TAB_LOCK);
    },
  };
}

function browserDeps(): LinkServiceDeps {
  const tabLock = browserTabLock();
  return {
    store: browserStore(),
    createTransport: (onClosed) =>
      createRelayTransport(RELAY_OVERRIDE ? { relayUrl: RELAY_OVERRIDE, onClosed } : { onClosed }),
    now: Date.now,
    random: webRandom,
    every: (ms, fn) => {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
    visibility: {
      hidden: () => document.visibilityState === "hidden",
      onChange: (fn) => {
        document.addEventListener("visibilitychange", fn);
        return () => document.removeEventListener("visibilitychange", fn);
      },
    },
    online: () => navigator.onLine,
    ...(tabLock ? { tabLock } : {}),
  };
}

/** The relay rooms, for a short-code rendezvous (M7c-T4b): same relay, same limits. */
export function pairingTransport(): TransportPort {
  return createRelayTransport(RELAY_OVERRIDE ? { relayUrl: RELAY_OVERRIDE } : {});
}

export async function bootLinkService(link: StoredLink): Promise<LinkService> {
  const service = new LinkService(link, browserDeps());
  setLinkService(service);
  await service.start();
  return service;
}

/**
 * Links this device with `secret` (from a QR, a pasted link, or a new one to show). A device
 * that was linked elsewhere first says goodbye to its old room. A new random device id per
 * pairing, so the relay cannot tie the new room to the old one.
 */
export async function pairWith(secret: string): Promise<LinkService | null> {
  await linkReady();
  const previous = currentLinkService();
  const label =
    previous?.snapshot().label ?? defaultDeviceLabel(navigator.userAgent, navigator.maxTouchPoints);
  await previous?.leave();
  const link: StoredLink = {
    v: 1,
    secret,
    deviceId: randomId(webRandom),
    label,
    pairedAt: Date.now(),
    devices: [],
  };
  if (!saveLink(link, browserStore())) return null;
  try {
    return await bootLinkService(link);
  } catch {
    // Could not start (WebCrypto missing…): forget it rather than keep a link that never works.
    setLinkService(null);
    clearLink(browserStore());
    return null;
  }
}

/** Unlink this device: goodbye to the room, the secret is deleted. */
export async function unlinkThisDevice(): Promise<void> {
  await linkReady();
  const service = currentLinkService();
  clearLink(browserStore());
  await service?.leave();
  setLinkService(null);
}

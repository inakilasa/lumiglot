// Main bundle: decides whether the link code is needed at all. Type-only imports from the
// lazy part, so unlinked users never download it and nothing connects for them.
import type { LinkService } from "./link-service";
import { loadLink, type StoredLink } from "./link-store";

let service: LinkService | null = null;
let booting: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

export function currentLinkService(): LinkService | null {
  return service;
}

export function subscribeLinkService(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Only the lazy link code calls this. The service it replaces is disposed for good. */
export function setLinkService(next: LinkService | null): void {
  if (next === service) return;
  service?.dispose();
  service = next;
  for (const listener of listeners) listener();
}

/**
 * Resolves once the start-up boot (if any) is done, so a pairing made meanwhile sees the
 * device's current link (to say goodbye to it, or to tell "already linked").
 */
export function linkReady(): Promise<void> {
  return booting;
}

type Boot = { bootLinkService: (link: StoredLink) => Promise<unknown> };

/**
 * At start-up: loads and starts the link only if this device was paired before. `load` is
 * `() => import("./link-boot")`, passed in by main.tsx so this file never imports the lazy part.
 */
export function startLinkIfPaired(load: () => Promise<Boot>): Promise<void> {
  const link = loadLink();
  if (!link || service) return booting;
  booting = load()
    .then(async ({ bootLinkService }) => {
      // Something linked or unlinked meanwhile: the stored link no longer decides.
      if (!service && loadLink()?.secret === link.secret) await bootLinkService(link);
    })
    .catch(() => undefined);
  return booting;
}

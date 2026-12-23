// Main bundle: decides whether the link code is needed at all. Type-only imports from the
// lazy part, so unlinked users never download it and nothing connects for them.
import type { LinkService } from "./link-service";
import { loadLink, type StoredLink } from "./link-store";

let service: LinkService | null = null;
const listeners = new Set<() => void>();

export function currentLinkService(): LinkService | null {
  return service;
}

export function subscribeLinkService(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Only the lazy link code calls this. */
export function setLinkService(next: LinkService | null): void {
  if (next === service) return;
  service?.stop();
  service = next;
  for (const listener of listeners) listener();
}

/**
 * At start-up: loads and starts the link only if this device was paired before. `load` is
 * `() => import("./link-boot")`, passed in by main.tsx so this file never imports the lazy part.
 */
export async function startLinkIfPaired(
  load: () => Promise<{ bootLinkService: (link: StoredLink) => Promise<unknown> }>,
): Promise<void> {
  const link = loadLink();
  if (!link || service) return;
  const { bootLinkService } = await load();
  await bootLinkService(link);
}

import type { AdapterSession, ServiceAdapter } from "./adapter";
import { genericAdapter } from "./generic";
import { testPageAdapter } from "./test-page";
import { youtubeAdapter } from "./youtube";

/** Adapters in the order they are tried: specific ones first, the generic <video> one last. */
export const ADAPTERS: readonly ServiceAdapter[] = __TEST_PAGE__
  ? [testPageAdapter, youtubeAdapter, genericAdapter]
  : [youtubeAdapter, genericAdapter];

/**
 * In another site's frame only the generic adapter runs: an embedded YouTube player is not the
 * watch page the YouTube adapter knows (docs/adr/0014).
 */
export function connectAdapter(doc: Document, inFrame = false): AdapterSession | null {
  for (const adapter of inFrame ? [genericAdapter] : ADAPTERS) {
    if (adapter.matches(doc)) {
      const session = adapter.connect(doc);
      if (session) return session;
    }
  }
  return null;
}

/** A specific adapter (not the generic one) knows this page: the top page then keeps the box. */
export const specificAdapterMatches = (doc: Document): boolean =>
  ADAPTERS.some((adapter) => adapter !== genericAdapter && adapter.matches(doc));

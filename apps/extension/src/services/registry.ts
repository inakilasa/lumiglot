import type { AdapterSession, ServiceAdapter } from "./adapter";
import { genericAdapter } from "./generic";
import { testPageAdapter } from "./test-page";
import { youtubeAdapter } from "./youtube";

/** Adapters in the order they are tried: specific ones first, the generic <video> one last. */
export const ADAPTERS: readonly ServiceAdapter[] = __TEST_PAGE__
  ? [testPageAdapter, youtubeAdapter, genericAdapter]
  : [youtubeAdapter, genericAdapter];

export function connectAdapter(doc: Document): AdapterSession | null {
  for (const adapter of ADAPTERS) {
    if (adapter.matches(doc)) {
      const session = adapter.connect(doc);
      if (session) return session;
    }
  }
  return null;
}

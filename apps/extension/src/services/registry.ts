import type { AdapterSession, ServiceAdapter } from "./adapter";
import { testPageAdapter } from "./test-page";
import { youtubeAdapter } from "./youtube";

/** Adapters in the order they are tried. M8-T2b/T3 add theirs here. */
export const ADAPTERS: readonly ServiceAdapter[] = __TEST_PAGE__
  ? [testPageAdapter, youtubeAdapter]
  : [youtubeAdapter];

export function connectAdapter(doc: Document): AdapterSession | null {
  for (const adapter of ADAPTERS) {
    if (adapter.matches(doc)) {
      const session = adapter.connect(doc);
      if (session) return session;
    }
  }
  return null;
}

// What happens to a site when its permission changes under us (the browser's prompt closed the
// popup, or the user removed the permission in the browser's own settings). Pure with injected
// parts, so it is tested with fakes; background.ts plugs in the browser.
import { siteKeyPrefix } from "../shared/settings";
import { originPattern, PENDING_MAX_AGE_MS, PENDING_PREFIX, siteOrigin } from "../shared/sites";
import { z } from "../shared/zod";

export interface LifecycleDeps {
  now(): number;
  /** Every stored key/value (the extension stores little). */
  all(): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
  hasPermission(pattern: string): Promise<boolean>;
  /** Turn the box on in a tab / take it off the site. */
  enable(origin: string, tabId: number): Promise<void>;
  disable(origin: string): Promise<void>;
}

const pendingSchema = z.object({ tabId: z.number().int(), at: z.number() });
const siteSchema = z.object({ enabled: z.boolean() }).loose();

function entries(all: Record<string, unknown>, prefix: string): Array<[string, unknown]> {
  return Object.entries(all).filter(([key]) => key.startsWith(prefix));
}

/** The user said yes in the browser's prompt: finish what the popup started. */
export async function finishPending(deps: LifecycleDeps, added: readonly string[]): Promise<void> {
  const all = await deps.all();
  for (const [key, value] of entries(all, PENDING_PREFIX)) {
    const origin = siteOrigin(key.slice(PENDING_PREFIX.length));
    const pending = pendingSchema.safeParse(value);
    const stale = !pending.success || deps.now() - pending.data.at > PENDING_MAX_AGE_MS;
    if (origin === null || stale) {
      await deps.remove([key]);
      continue;
    }
    if (!added.includes(originPattern(origin))) continue;
    await deps.remove([key]);
    await startSite(deps, origin, pending.data.tabId, all[`${siteKeyPrefix}${origin}`]);
  }
}

async function startSite(
  deps: LifecycleDeps,
  origin: string,
  tabId: number,
  previous: unknown,
): Promise<void> {
  const site = { ...(typeof previous === "object" && previous ? previous : {}), enabled: true };
  await deps.set({ [`${siteKeyPrefix}${origin}`]: site });
  try {
    await deps.enable(origin, tabId);
  } catch {
    await deps.set({ [`${siteKeyPrefix}${origin}`]: { ...site, enabled: false } });
  }
}

/** Sites that are on but lost their permission (removed in the browser's settings) go back to off. */
export async function dropSitesWithoutPermission(
  deps: LifecycleDeps,
  removed?: readonly string[],
): Promise<void> {
  const all = await deps.all();
  for (const [key, value] of entries(all, siteKeyPrefix)) {
    const origin = siteOrigin(key.slice(siteKeyPrefix.length));
    const site = siteSchema.safeParse(value);
    if (origin === null || !site.success || !site.data.enabled) continue;
    const pattern = originPattern(origin);
    const gone = removed ? removed.includes(pattern) : !(await deps.hasPermission(pattern));
    if (!gone) continue;
    await deps.set({ [key]: { ...site.data, enabled: false } });
    await deps.disable(origin);
  }
}

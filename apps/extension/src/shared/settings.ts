// Everything the extension remembers, in the extension's own storage. Validated on every read:
// storage is a boundary like any other.
import { browser } from "wxt/browser";
import { isValidPlacement, type Placement } from "../overlay/placement";
import { z } from "./zod";

const placementSchema = z
  .object({ left: z.number(), bottom: z.number(), width: z.number() })
  .refine(isValidPlacement);

export const settingsSchema = z.object({
  textScale: z.number().min(0.6).max(2.5).catch(1),
  backgroundOpacity: z.number().min(0).max(1).catch(0),
});
export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = { textScale: 1, backgroundOpacity: 0 };

const siteSchema = z.object({
  enabled: z.boolean().catch(false),
  placement: placementSchema.optional().catch(undefined),
});
export type SiteState = { enabled: boolean; placement?: Placement | undefined };

export const SETTINGS_KEY = "settings";
export const siteKey = (origin: string) => `site:${origin}`;

export async function readSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  return settingsSchema.parse(stored[SETTINGS_KEY] ?? {});
}

export async function writeSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: settingsSchema.parse(settings) });
}

export function parseSite(value: unknown): SiteState {
  const parsed = siteSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : { enabled: false };
}

export async function readSite(origin: string): Promise<SiteState> {
  const stored = await browser.storage.local.get(siteKey(origin));
  return parseSite(stored[siteKey(origin)]);
}

export async function writeSite(origin: string, state: SiteState): Promise<void> {
  await browser.storage.local.set({ [siteKey(origin)]: state });
}

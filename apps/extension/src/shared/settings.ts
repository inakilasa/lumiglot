// Everything the extension remembers, in the extension's own storage. Validated on every read:
// storage is a boundary like any other.
import type { Profile } from "@lumiglot/core";
import { SUBTITLE_MODES } from "@lumiglot/nlp";
import { browser } from "wxt/browser";
import { isValidPlacement } from "../overlay/placement";
import { createSerial } from "./serial";
import { z } from "./zod";

const placementSchema = z
  .object({ left: z.number(), bottom: z.number(), width: z.number() })
  .refine(isValidPlacement);

// The same list as core's CEFR_LEVELS; core is not imported here so the injected script stays small
// (core also holds the database code). The type check below keeps the two in step.
const CEFR_LEVEL_LIST = [
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
] as const satisfies readonly Profile["cefr"][];
const _allLevels: Profile["cefr"] extends (typeof CEFR_LEVEL_LIST)[number] ? true : never = true;
void _allLevels;

export const settingsSchema = z.object({
  textScale: z.number().min(0.6).max(2.5).catch(1),
  backgroundOpacity: z.number().min(0).max(1).catch(0),
  /** What sits under the original line: nothing, the line in your language, or only the hard words. */
  mode: z.enum(SUBTITLE_MODES).catch("original"),
  level: z.enum(CEFR_LEVEL_LIST).catch("B1"),
  /** Level in French; until it is chosen, the first one. */
  levelFr: z.enum(CEFR_LEVEL_LIST).optional().catch(undefined),
  /** The same in Italian. */
  levelIt: z.enum(CEFR_LEVEL_LIST).optional().catch(undefined),
  /** The same in Spanish. */
  levelEs: z.enum(CEFR_LEVEL_LIST).optional().catch(undefined),
  /** Language of the glosses and the second line. Only a language tag, never free text. */
  nativeLang: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/)
    .catch("es"),
  /** Pause the film while a word is open and resume it on closing. */
  pauseOnWord: z.boolean().catch(true),
});
export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = {
  textScale: 1,
  backgroundOpacity: 0,
  mode: "original",
  level: "B1",
  nativeLang: "es",
  pauseOnWord: true,
};

/** Where the level of a language is kept; English has the first one there was. */
const LEVEL_KEYS = { en: "level", fr: "levelFr", it: "levelIt", es: "levelEs" } as const;
type LevelKey = (typeof LEVEL_KEYS)[keyof typeof LEVEL_KEYS];
export const levelKeyOf = (lang: string): LevelKey =>
  lang === "fr" || lang === "it" || lang === "es" ? LEVEL_KEYS[lang] : LEVEL_KEYS.en;

/** The level for the words of a film in `lang`. */
export function levelIn(
  settings: Pick<Settings, "level" | "levelFr" | "levelIt" | "levelEs">,
  lang: string,
): Settings["level"] {
  const key = levelKeyOf(lang);
  return settings[key] ?? "A1";
}

/** Another site's frame the user allowed inside this page only (docs/adr/0014). Key = the frame's origin. */
const frameStateSchema = z.object({ placement: placementSchema.optional().catch(undefined) });
const MAX_FRAMES = 20;
const framesSchema = z
  .record(z.string().max(300), frameStateSchema)
  .refine((frames) => Object.keys(frames).length <= MAX_FRAMES)
  .optional()
  .catch(undefined);

const siteSchema = z.object({
  enabled: z.boolean().catch(false),
  placement: placementSchema.optional().catch(undefined),
  frames: framesSchema,
});
export type SiteState = z.infer<typeof siteSchema>;

export const SETTINGS_KEY = "settings";
export const siteKeyPrefix = "site:";
export const siteKey = (origin: string) => `${siteKeyPrefix}${origin}`;

export async function readSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  return settingsSchema.parse(stored[SETTINGS_KEY] ?? {});
}

export async function writeSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: settingsSchema.parse(settings) });
}

/** Change some settings and keep the rest (the popup and the options page both write). */
const serial = createSerial();
export function patchSettings(patch: Partial<Settings>): Promise<void> {
  return serial(async () => writeSettings({ ...(await readSettings()), ...patch }));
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

/** Change a site's state from its CURRENT value (read in the same queue). `onlyIfEnabled` as below. */
export function updateSite(
  origin: string,
  change: (site: SiteState) => SiteState,
  onlyIfEnabled = false,
): Promise<void> {
  return serial(async () => {
    const current = await readSite(origin);
    if (onlyIfEnabled && !current.enabled) return;
    await writeSite(origin, change(current));
  });
}

/** Change part of a site's state and keep the rest. `onlyIfEnabled`: do nothing for a site that is off (a late save must not undo "off"). */
export function patchSite(
  origin: string,
  patch: Partial<SiteState>,
  onlyIfEnabled = false,
): Promise<void> {
  return serial(async () => {
    const current = await readSite(origin);
    if (onlyIfEnabled && !current.enabled) return;
    await writeSite(origin, { ...current, ...patch });
  });
}

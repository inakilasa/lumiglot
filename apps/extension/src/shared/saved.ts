// Words you save, in the extension's own storage. Only the background and the options page read
// them; the script in the page never does. Validated on every read.
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  type Backup,
  newSavedItem,
  type SavedItem,
  type SaveRequest,
  savedItemFingerprint,
  savedItemSchema,
} from "@lumiglot/core";
import { browser } from "wxt/browser";
import { createSerial } from "./serial";
import { z } from "./zod";

export const SAVED_KEY = "saved";
/** Far below the PWA backup limit (50 000), so an export is always accepted. */
export const MAX_SAVED = 5_000;
/** storage.local holds about 10 MB for everything the extension keeps: stop well before it. */
export const MAX_SAVED_BYTES = 5_000_000;

const listSchema = z.array(z.unknown());

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Records that fail validation are skipped, not shown. */
export function parseSaved(value: unknown): SavedItem[] {
  const list = listSchema.safeParse(value);
  if (!list.success) return [];
  return list.data.flatMap((row) => {
    const parsed = savedItemSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

export async function readSaved(): Promise<SavedItem[]> {
  const stored = await browser.storage.local.get(SAVED_KEY);
  return parseSaved(stored[SAVED_KEY]);
}

const serial = createSerial();

/** Same word + same line + same title keeps one record (as in the PWA). Throws when full or invalid. */
export function saveWord(request: SaveRequest, now = Date.now()): Promise<SavedItem> {
  return serial(async () => {
    const id = `${request.lang}:${await sha256Hex(savedItemFingerprint(request))}`;
    const item = newSavedItem(request, id, now);
    // Records this version cannot read are kept as they are (a newer version may have written them).
    const stored = (await browser.storage.local.get(SAVED_KEY))[SAVED_KEY];
    const raw = listSchema.safeParse(stored).data ?? [];
    const others = raw.filter((row) => (savedItemSchema.safeParse(row).data?.id ?? null) !== id);
    const size = JSON.stringify(others).length;
    if (others.length >= MAX_SAVED || size > MAX_SAVED_BYTES)
      throw new Error("saved words are full");
    await browser.storage.local.set({ [SAVED_KEY]: [...others, item] });
    return item;
  });
}

export function clearSaved(): Promise<void> {
  return serial(() => browser.storage.local.remove(SAVED_KEY));
}

/** The PWA's backup file (core `backupSchema`), holding only the saved words. */
export function buildBackup(items: readonly SavedItem[], now = Date.now()): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    tables: {
      profiles: [],
      lexemes: [],
      saved: [...items],
      cards: [],
      tracks: [],
      analyses: [],
      history: [],
      stats: [],
    },
  };
}

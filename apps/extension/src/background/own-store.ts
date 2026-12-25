// Keeps the learner's own file per tab, in session storage (cleared when the browser closes, and
// when the tab closes). Only for a page of a site the user turned on; only that same page gets it back.
import { browser } from "wxt/browser";
import type { OwnTimeMap } from "../shared/own-subs";
import { IDENTITY_MAP, type OwnRecord, ownKey, ownRecordSchema, pageKey } from "../shared/own-subs";
import { readSite } from "../shared/settings";
import { siteOrigin } from "../shared/sites";

const area = () => browser.storage.session;

/** The tab's page, if it is on a site the user turned on. */
async function enabledPage(tabId: number): Promise<string | null> {
  const tab = await browser.tabs.get(tabId).catch(() => null);
  const origin = siteOrigin(tab?.url);
  if (!origin || !(await readSite(origin)).enabled) return null;
  return pageKey(tab?.url);
}

export async function readOwn(tabId: number, url: string | undefined): Promise<OwnRecord | null> {
  const raw = (await area().get(ownKey(tabId)))[ownKey(tabId)];
  const record = ownRecordSchema.safeParse(raw);
  if (!record.success) return null;
  return record.data.pageKey === pageKey(url) ? record.data : null;
}

export async function storeOwn(
  tabId: number,
  name: string,
  cues: OwnRecord["cues"],
): Promise<boolean> {
  const page = await enabledPage(tabId);
  if (!page) return false;
  const record = ownRecordSchema.safeParse({ name, pageKey: page, cues, map: IDENTITY_MAP });
  if (!record.success) return false;
  await area().set({ [ownKey(tabId)]: record.data });
  return true;
}

export async function storeOwnMap(
  tabId: number,
  url: string | undefined,
  map: OwnTimeMap,
  lastLock: OwnRecord["lastLock"],
): Promise<void> {
  const record = await readOwn(tabId, url);
  if (!record) return;
  const next = ownRecordSchema.safeParse({ ...record, map, ...(lastLock ? { lastLock } : {}) });
  if (next.success) await area().set({ [ownKey(tabId)]: next.data });
}

export const clearOwn = (tabId: number) => area().remove(ownKey(tabId));

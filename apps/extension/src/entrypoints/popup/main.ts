import { browser } from "wxt/browser";
import { translator } from "../../shared/i18n";
import type { BackgroundMessage, PageMessage, PageStatus } from "../../shared/messages";
import {
  DEFAULT_SETTINGS,
  readSettings,
  readSite,
  writeSettings,
  writeSite,
} from "../../shared/settings";
import { originPattern, siteOrigin } from "../../shared/sites";
import { z } from "../../shared/zod";

const t = translator();
const statusSchema = z.object({ adapter: z.string().nullable(), adjusting: z.boolean() });
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function targetTab(): Promise<{ id: number; url: string | undefined } | null> {
  // A tab id in the address lets the page be opened as a normal tab (tests, screenshots).
  const wanted = Number(new URLSearchParams(location.search).get("tabId"));
  const tab =
    Number.isInteger(wanted) && wanted > 0
      ? await browser.tabs.get(wanted)
      : (await browser.tabs.query({ active: true, currentWindow: true }))[0];
  return tab?.id === undefined ? null : { id: tab.id, url: tab.url };
}

async function askPage(tabId: number, message: PageMessage): Promise<PageStatus | null> {
  try {
    const reply = statusSchema.safeParse(await browser.tabs.sendMessage(tabId, message));
    return reply.success ? reply.data : null;
  } catch {
    return null; // nothing injected there: the site is off
  }
}

async function send(message: BackgroundMessage): Promise<boolean> {
  const answer = z
    .object({ ok: z.boolean() })
    .safeParse(await browser.runtime.sendMessage(message));
  return answer.success && answer.data.ok;
}

function showStatus(on: boolean, status: PageStatus | null) {
  $("status").textContent = !on
    ? t("popup.statusOff")
    : status?.adapter
      ? t("popup.statusReady")
      : t("popup.statusNoPlayer");
  $("settings").hidden = !on;
}

function labelPopup() {
  $("toggle-label").textContent = t("popup.toggle");
  $("size-label").textContent = t("popup.textSize");
  $("opacity-label").textContent = t("popup.opacity");
  $("denied").textContent = t("popup.denied");
}

type Tab = { id: number; url: string | undefined };

async function turnOn(tab: Tab, origin: string, toggle: HTMLInputElement) {
  const pattern = originPattern(origin);
  // Straight from the click: the browser asks the user for this one site only.
  const granted = await browser.permissions.request({ origins: [pattern] }).catch(() => false);
  // The flag goes first: the injected script looks at it and adds nothing when it is off.
  if (granted) await writeSite(origin, { ...(await readSite(origin)), enabled: true });
  const done = granted && (await send({ type: "enable-site", origin, tabId: tab.id }));
  if (!done) {
    await writeSite(origin, { ...(await readSite(origin)), enabled: false });
    toggle.checked = false;
    $("denied").hidden = false;
    return;
  }
  showStatus(true, await askPage(tab.id, { type: "status" }));
}

async function turnOff(origin: string) {
  await writeSite(origin, { ...(await readSite(origin)), enabled: false });
  await send({ type: "disable-site", origin });
  await browser.permissions.remove({ origins: [originPattern(origin)] }).catch(() => false);
  showStatus(false, null);
}

function bindSettings(tab: Tab) {
  const size = $<HTMLInputElement>("size");
  const opacity = $<HTMLInputElement>("opacity");
  const adjust = $<HTMLButtonElement>("adjust");
  let adjusting = false;
  const label = () => {
    adjust.textContent = adjusting ? t("popup.adjustDone") : t("popup.adjust");
  };
  label();
  void readSettings().then((settings) => {
    size.value = String(settings.textScale);
    opacity.value = String(settings.backgroundOpacity);
  });
  const save = () =>
    writeSettings({
      ...DEFAULT_SETTINGS,
      textScale: Number(size.value),
      backgroundOpacity: Number(opacity.value),
    });
  size.addEventListener("input", save);
  opacity.addEventListener("input", save);
  adjust.addEventListener("click", async () => {
    adjusting = !adjusting;
    label();
    await askPage(tab.id, { type: "adjust", on: adjusting });
  });
}

async function main() {
  labelPopup();
  const tab = await targetTab();
  const origin = siteOrigin(tab?.url);
  if (!tab || !origin) {
    $("no-site").textContent = t("popup.noSite");
    $("no-site").hidden = false;
    return;
  }
  $("controls").hidden = false;
  $("site").textContent = `${t("popup.site")}: ${origin}`;
  const toggle = $<HTMLInputElement>("toggle");
  const site = await readSite(origin);
  toggle.checked = site.enabled;
  bindSettings(tab);
  showStatus(site.enabled, site.enabled ? await askPage(tab.id, { type: "status" }) : null);
  toggle.addEventListener("change", async () => {
    $("denied").hidden = true;
    await (toggle.checked ? turnOn(tab, origin, toggle) : turnOff(origin));
  });
}

void main();

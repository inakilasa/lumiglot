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

const t = translator();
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
    return ((await browser.tabs.sendMessage(tabId, message)) as PageStatus | undefined) ?? null;
  } catch {
    return null; // nothing injected there: the site is off
  }
}

async function send(message: BackgroundMessage): Promise<boolean> {
  const answer = (await browser.runtime.sendMessage(message)) as { ok?: boolean } | undefined;
  return answer?.ok === true;
}

function showStatus(on: boolean, status: PageStatus | null) {
  $("status").textContent = !on
    ? t("popup.statusOff")
    : status?.adapter
      ? t("popup.statusReady")
      : t("popup.statusNoPlayer");
  $("settings").hidden = !on;
}

async function main() {
  $("toggle-label").textContent = t("popup.toggle");
  $("size-label").textContent = t("popup.textSize");
  $("opacity-label").textContent = t("popup.opacity");
  $("denied").textContent = t("popup.denied");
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
  const size = $<HTMLInputElement>("size");
  const opacity = $<HTMLInputElement>("opacity");
  const adjust = $<HTMLButtonElement>("adjust");
  const settings = await readSettings();
  size.value = String(settings.textScale);
  opacity.value = String(settings.backgroundOpacity);
  const site = await readSite(origin);
  toggle.checked = site.enabled;
  let adjusting = false;
  const setAdjustLabel = () => {
    adjust.textContent = adjusting ? t("popup.adjustDone") : t("popup.adjust");
  };
  setAdjustLabel();
  showStatus(site.enabled, site.enabled ? await askPage(tab.id, { type: "status" }) : null);

  toggle.addEventListener("change", async () => {
    $("denied").hidden = true;
    const pattern = originPattern(origin);
    if (toggle.checked) {
      // Straight from the click: the browser asks the user for this one site only.
      const granted = await browser.permissions.request({ origins: [pattern] });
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
    } else {
      await writeSite(origin, { ...(await readSite(origin)), enabled: false });
      await send({ type: "disable-site", origin });
      await browser.permissions.remove({ origins: [pattern] }).catch(() => false);
      showStatus(false, null);
    }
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
    setAdjustLabel();
    await askPage(tab.id, { type: "adjust", on: adjusting });
  });
}

void main();

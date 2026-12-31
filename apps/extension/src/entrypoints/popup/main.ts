import { CEFR_LEVELS } from "@lumiglot/core";
import { filmColour } from "@lumiglot/ui";
import { browser } from "wxt/browser";
import { ownStatusSchema } from "../../shared/audio-messages";
import { pickLanguage, translator } from "../../shared/i18n";
import type { BackgroundMessage, PageMessage, PageStatus } from "../../shared/messages";
import {
  patchSettings,
  patchSite,
  readSettings,
  readSite,
  settingsSchema,
} from "../../shared/settings";
import { isRefusedSite, originPattern, pendingKey, siteOrigin } from "../../shared/sites";
import { z } from "../../shared/zod";
import { bindModePicker } from "../../ui/mode-picker";
import { askBox } from "./ask-box";
import { askFrames, createFramesSection } from "./frames-section";
import { createLinkSection } from "./link-section";
import { createOwnSection } from "./own-section";

const t = translator();
// The page language follows the interface language (screen readers pick the voice from it).
document.documentElement.lang = pickLanguage(browser.i18n.getUILanguage());
const statusSchema = z.object({
  adapter: z.string().nullable(),
  adjusting: z.boolean(),
  bareFullscreen: z.boolean(),
  own: ownStatusSchema.nullable(),
  title: z.string().max(200).nullable().catch(null),
});
const STATUS_EVERY_MS = 1_000;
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
    // To the frame holding the box (the top page, or an allowed frame): docs/adr/0014.
    const reply = statusSchema.safeParse(await askBox(tabId, message));
    return reply.success ? reply.data : null;
  } catch {
    return null;
  }
}

async function send(message: BackgroundMessage): Promise<boolean> {
  const answer = z
    .object({ ok: z.boolean() })
    .safeParse(await browser.runtime.sendMessage(message));
  return answer.success && answer.data.ok;
}

function statusText(on: boolean, status: PageStatus | null): string {
  if (!on) return t("popup.statusOff");
  if (status?.own?.own && status.own.hasVideo) return t("popup.statusOwn");
  return status?.adapter ? t("popup.statusReady") : t("popup.statusNoPlayer");
}

/** The block on top: the film in its own colour, as in the app, once there is one. */
function showFilm(title: string | null) {
  const hero = $("hero");
  $("film").hidden = !title;
  $("film").textContent = title ?? "";
  hero.classList.toggle("on-field", Boolean(title));
  if (title) hero.dataset.film = filmColour(title);
  else delete hero.dataset.film;
}

/** Read aloud when it changes, not every second. */
function setText(id: string, text: string) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

function showStatus(on: boolean, status: PageStatus | null) {
  setText("status", statusText(on, status));
  showFilm(on && status?.own?.hasVideo ? status.title : null);
  for (const id of ["settings", "look"]) $(id).hidden = !on;
  if (!on) $("frames").hidden = true;
  $("bare").hidden = !(on && status?.bareFullscreen);
}

function labelPopup() {
  $("toggle-label").textContent = t("popup.toggle");
  $("size-label").textContent = t("popup.textSize");
  $("opacity-label").textContent = t("popup.opacity");
  $("denied").textContent = t("popup.denied");
  $("mode-label").textContent = t("popup.mode");
  $("level-label").textContent = t("popup.level");
  $("bare").textContent = t("popup.bareFullscreen");
  $("options").textContent = t("popup.options");
  $("look-label").textContent = t("popup.look");
}

type Tab = { id: number; url: string | undefined };

async function turnOn(tab: Tab, origin: string, toggle: HTMLInputElement) {
  const pattern = originPattern(origin);
  // The browser's prompt can close this popup. Say what the user wants first: the background
  // hears "permission added" and finishes the job even if nobody is here to do it.
  // The write is started but not awaited: Firefox only accepts `permissions.request` in the same
  // turn as the click, and an `await` before it would lose that.
  const intention = browser.storage.local.set({
    [pendingKey(origin)]: { tabId: tab.id, at: Date.now() },
  });
  // Straight from the click: the browser asks the user for this one site only.
  const granted = await browser.permissions.request({ origins: [pattern] }).catch(() => false);
  await intention;
  if (!granted) {
    await browser.storage.local.remove(pendingKey(origin));
    toggle.checked = false;
    $("denied").hidden = false;
    return;
  }
  // The popup survived the prompt: finish here too (the background's part is safe to repeat).
  await patchSite(origin, { enabled: true });
  const done = await send({ type: "enable-site", origin, tabId: tab.id });
  await browser.storage.local.remove(pendingKey(origin));
  if (!done) {
    await patchSite(origin, { enabled: false });
    toggle.checked = false;
    $("denied").hidden = false;
    return;
  }
  showStatus(true, await askPage(tab.id, { type: "status" }));
}

async function turnOff(origin: string) {
  await patchSite(origin, { enabled: false });
  // The background gives the permissions back (this site's and its frames'), unless still needed.
  await send({ type: "disable-site", origin });
  showStatus(false, null);
}

function bindSettings(tab: Tab) {
  const size = $<HTMLInputElement>("size");
  const opacity = $<HTMLInputElement>("opacity");
  const adjust = $<HTMLButtonElement>("adjust");
  const showMode = bindModePicker($("mode"), t);
  const level = $<HTMLSelectElement>("level");
  for (const value of CEFR_LEVELS) level.add(new Option(value, value));
  level.addEventListener(
    "change",
    () => void patchSettings({ level: settingsSchema.shape.level.parse(level.value) }),
  );
  let adjusting = false;
  const label = () => {
    adjust.textContent = adjusting ? t("popup.adjustDone") : t("popup.adjust");
  };
  label();
  void readSettings().then((settings) => {
    size.value = String(settings.textScale);
    opacity.value = String(settings.backgroundOpacity);
    showMode(settings.mode);
    level.value = settings.level;
  });
  // Sliders write only their own settings: the mode and level are changed from the same page.
  const save = () =>
    patchSettings({ textScale: Number(size.value), backgroundOpacity: Number(opacity.value) });
  size.addEventListener("input", save);
  opacity.addEventListener("input", save);
  $("options").addEventListener("click", (event) => {
    event.preventDefault();
    void browser.runtime.openOptionsPage();
  });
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
    $("no-site").textContent = t(isRefusedSite(tab?.url) ? "popup.refusedSite" : "popup.noSite");
    $("no-site").hidden = false;
    return;
  }
  $("options").hidden = false;
  $("site").textContent = `${t("popup.site")}: ${origin}`;
  const toggle = $<HTMLInputElement>("toggle");
  const site = await readSite(origin);
  toggle.checked = site.enabled;
  bindSettings(tab);
  const own = createOwnSection(tab.id);
  createLinkSection(tab.id, origin);
  const lookAtFrames = async () => {
    const reply = toggle.checked ? await askFrames(tab.id) : null;
    frames.render(reply);
    own.blockListening(reply && reply.listen !== "ok" ? reply.listen : null);
  };
  const frames = createFramesSection(tab.id, origin, () => void lookAtFrames());
  toggle.addEventListener("change", async () => {
    $("denied").hidden = true;
    await (toggle.checked ? turnOn(tab, origin, toggle) : turnOff(origin));
    if (!toggle.checked) own.render(null);
    await lookAtFrames();
  });
  // Shown only when it works: a press before this point would be lost.
  $("switch").hidden = false;
  if (!toggle.checked) showStatus(false, null);
  const first = toggle.checked ? await askPage(tab.id, { type: "status" }) : null;
  if (toggle.checked) showStatus(true, first);
  await lookAtFrames();
  own.render(first?.own ?? null);
  // While the popup is open: the offset and the listening state change under it, and the box can
  // start a moment after turning on (or move to a frame).
  setInterval(async () => {
    if (!toggle.checked) return own.render(null);
    const status = await askPage(tab.id, { type: "status" });
    showStatus(true, status);
    own.render(status?.own ?? null);
  }, STATUS_EVERY_MS);
}

void main();

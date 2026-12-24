// The page where the learner picks an own subtitle file for one tab (M8-T4). A page of its own (not
// the popup): the browser's file dialog closes popups. The file is parsed here, as untrusted text with
// limits; only plain cues go to the background, which keeps them for that tab and page.
import { browser } from "wxt/browser";
import { readOwnFile } from "../../own/own-file";
import { pickLanguage, translator } from "../../shared/i18n";
import { z } from "../../shared/zod";

const t = translator();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function tabIdFromAddress(): number | null {
  const id = Number(new URLSearchParams(location.search).get("tabId"));
  return Number.isInteger(id) && id >= 0 ? id : null;
}

async function load(tabId: number, file: File) {
  const result = $("result");
  const read = await readOwnFile(file);
  if (!read.ok) {
    result.textContent = t(`subs.${read.problem}`);
    return;
  }
  const reply = z
    .object({ ok: z.boolean() })
    .safeParse(
      await browser.runtime
        .sendMessage({ type: "own-set", tabId, name: read.name, cues: read.cues })
        .catch(() => null),
    );
  if (!reply.success || !reply.data.ok) {
    result.textContent = t("subs.refused");
    return;
  }
  result.textContent = t("subs.done", { name: read.name, n: read.cues.length });
  $("back").hidden = false;
  $("back").focus();
}

function main() {
  document.title = t("subs.title");
  document.documentElement.lang = pickLanguage(browser.i18n.getUILanguage());
  $("title").textContent = t("subs.title");
  $("intro").textContent = t("subs.intro");
  $("pick-label").textContent = t("subs.pick");
  $("back").textContent = t("subs.back");
  const tabId = tabIdFromAddress();
  const pick = $<HTMLInputElement>("pick");
  if (tabId === null) {
    $("result").textContent = t("subs.noTab");
    pick.disabled = true;
    return;
  }
  pick.addEventListener("change", () => {
    const file = pick.files?.[0];
    if (file) void load(tabId, file);
  });
  $("back").addEventListener("click", async () => {
    await browser.tabs.update(tabId, { active: true }).catch(() => undefined);
    const self = await browser.tabs.getCurrent();
    if (self?.id !== undefined) await browser.tabs.remove(self.id);
  });
}

main();

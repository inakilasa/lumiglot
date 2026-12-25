// The popup's "Your phone" section (M8-T5a): share this tab with the linked phone, stop, or open the
// link page. The background decides; this only shows its status. Chrome only for now.
import { browser } from "wxt/browser";
import { type LinkStatus, linkChangedSchema, linkStatusSchema } from "../../link/page-messages";
import { translator } from "../../shared/i18n";

const t = translator();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function ask(message: unknown): Promise<LinkStatus | null> {
  const reply = await browser.runtime.sendMessage(message).catch(() => null);
  const parsed = linkStatusSchema.safeParse(reply);
  return parsed.success ? parsed.data : null;
}

function render(tabId: number, status: LinkStatus | null): void {
  const share = $<HTMLButtonElement>("phone-share");
  const stop = $<HTMLButtonElement>("phone-stop");
  const here = status?.tabId === tabId;
  share.hidden = !status?.paired || here;
  stop.hidden = !here;
  $("phone-page").textContent = t(status?.paired ? "link.popup.manage" : "link.popup.pair");
  const state = $("phone-state");
  if (!status?.paired) state.textContent = t("link.popup.notPaired");
  else if (here) state.textContent = t("link.popup.sharingHere");
  else if (status.refused === "no-box") state.textContent = t("link.popup.noBox");
  else if (status.tabId !== null) state.textContent = t("link.popup.sharingOther");
  else state.textContent = "";
}

export function createLinkSection(tabId: number, page: string): void {
  $("phone").hidden = false;
  $("phone-heading").textContent = t("link.popup.heading");
  if (import.meta.env.BROWSER === "firefox") {
    $("phone-state").textContent = t("link.popup.firefox");
    return;
  }
  $("phone-share").textContent = t("link.popup.share");
  $("phone-stop").textContent = t("link.popup.stop");
  const refresh = async (message: unknown) => render(tabId, await ask(message));
  $("phone-share").addEventListener(
    "click",
    () => void refresh({ type: "link-share", tabId, page }),
  );
  $("phone-stop").addEventListener("click", () => void refresh({ type: "link-stop" }));
  $("phone-page").addEventListener("click", (event) => {
    event.preventDefault();
    void browser.tabs.create({ url: browser.runtime.getURL("/link.html") });
  });
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (linkChangedSchema.safeParse(raw).success) void refresh({ type: "link-status" });
  });
  void refresh({ type: "link-status" });
}

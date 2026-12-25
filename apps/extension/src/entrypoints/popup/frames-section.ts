// The popup's "video in another site's frame" part (M8-T2c, docs/adr/0014). For each big frame of
// another site it says plainly which site would be asked for and why, and asks the browser for that
// one site only after a press. Allowed sites are listed with a button to take them back. Site names
// are shown with textContent only.
import { browser } from "wxt/browser";
import { pendingFrameKey, withFrame } from "../../shared/frames";
import { translator } from "../../shared/i18n";
import { type FramesReply, framesReplySchema } from "../../shared/messages";
import { patchSite, readSite } from "../../shared/settings";
import { originPattern } from "../../shared/sites";

const t = translator();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
type Site = FramesReply["sites"][number];

export async function askFrames(tabId: number): Promise<FramesReply | null> {
  const reply = framesReplySchema.safeParse(
    await browser.runtime.sendMessage({ type: "frames", tabId }).catch(() => null),
  );
  return reply.success ? reply.data : null;
}

/** Straight from the press: nothing is awaited before the browser's prompt (Firefox needs that). */
async function allow(tabId: number, page: string, frame: string): Promise<boolean> {
  // The prompt can close the popup: the background then finishes from this note.
  const intention = browser.storage.local.set({
    [pendingFrameKey(page, frame)]: { tabId, at: Date.now() },
  });
  const granted = await browser.permissions
    .request({ origins: [originPattern(frame)] })
    .catch(() => false);
  await intention;
  if (granted) {
    const site = await readSite(page);
    await patchSite(page, { frames: withFrame(site, frame).frames }, true);
    await browser.runtime
      .sendMessage({ type: "enable-frame", page, frame, tabId })
      .catch(() => null);
  }
  await browser.storage.local.remove(pendingFrameKey(page, frame));
  return granted;
}

function row(site: Site, page: string, act: (site: Site) => Promise<void>): HTMLElement {
  const item = document.createElement("div");
  item.className = "frame-site";
  const text = document.createElement("p");
  const host = new URL(site.origin).host;
  if (site.refused) {
    text.textContent = t("frames.refused", { site: host });
    item.append(text);
    return item;
  }
  text.textContent = t(site.allowed ? "frames.allowed" : "frames.found", { site: host });
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = t(site.allowed ? "frames.allowedNote" : "frames.askNote", {
    site: host,
    page: new URL(page).host,
  });
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t(site.allowed ? "frames.remove" : "frames.allow", { site: host });
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    await act(site);
    button.disabled = false;
  });
  item.append(text, note, button);
  return item;
}

export function createFramesSection(tabId: number, page: string, onChange: () => void) {
  const render = (reply: FramesReply | null) => {
    const list = $("frames-list");
    const sites = reply?.sites ?? [];
    $("frames").hidden = sites.length === 0;
    list.replaceChildren(...sites.map((site) => row(site, page, act)));
  };
  const act = async (site: Site) => {
    $("frames-denied").hidden = true;
    if (site.allowed) {
      await browser.runtime
        .sendMessage({ type: "disable-frame", page, frame: site.origin })
        .catch(() => null);
    } else if (!(await allow(tabId, page, site.origin))) {
      $("frames-denied").hidden = false;
    }
    render(await askFrames(tabId));
    onChange();
  };
  $("frames-heading").textContent = t("frames.heading");
  $("frames-denied").textContent = t("frames.denied");
  return { render };
}

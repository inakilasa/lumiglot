// The popup talks to the copy of the page script that holds the box: the top page's, or the one in
// an allowed frame (docs/adr/0014). Messages always name that frame; never all frames at once.
import { browser } from "wxt/browser";
import { boxFrameReplySchema } from "../../shared/messages";

export async function askBox(tabId: number, message: object): Promise<unknown> {
  const reply = boxFrameReplySchema.safeParse(
    await browser.runtime.sendMessage({ type: "box-frame", tabId }).catch(() => null),
  );
  const frameId = reply.success ? reply.data.frameId : null;
  if (frameId === null) return null; // nothing running there yet, or the site is off
  return browser.tabs.sendMessage(tabId, message, { frameId }).catch(() => null);
}

// Injected into a page ONLY after the user turned the extension on for that site (see background.ts).
// Unlisted script: it has no `matches` of its own, so the manifest asks for no host access here.
import { browser } from "wxt/browser";
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { createController } from "../overlay/controller";
import { connectAdapter } from "../services/registry";
import { translator } from "../shared/i18n";
import { type PageStatus, pageMessageSchema } from "../shared/messages";
import { readSettings, readSite, SETTINGS_KEY, siteKey, writeSite } from "../shared/settings";
import { siteOrigin } from "../shared/sites";

const GUARD = Symbol.for("lumiglot.overlay.running");

type Guarded = typeof globalThis & { [GUARD]?: boolean };

async function start(): Promise<void> {
  const origin = siteOrigin(location.href);
  if (origin === null || (globalThis as Guarded)[GUARD]) return;
  const first = await readSite(origin);
  if (!first.enabled) return; // Not turned on for this site: add nothing to the page.
  (globalThis as Guarded)[GUARD] = true;

  const session = connectAdapter(document);
  const t = translator();
  const controller = session
    ? createController({
        doc: document,
        session,
        labels: {
          label: t("box.label"),
          sample: t("box.sample"),
          reset: t("box.reset"),
          resizeLeft: t("box.resizeLeft"),
          resizeRight: t("box.resizeRight"),
        },
        savePlacement: (placement) => {
          void readSite(origin).then((site) => writeSite(origin, { ...site, placement }));
        },
      })
    : null;

  const refresh = async () => {
    const [settings, site] = await Promise.all([readSettings(), readSite(origin)]);
    if (!site.enabled) {
      stop();
      return;
    }
    controller?.update(settings, site);
  };

  const onStorage = (changes: Record<string, unknown>) => {
    if (SETTINGS_KEY in changes || siteKey(origin) in changes) void refresh();
  };
  const onMessage = (
    raw: unknown,
    sender: { id?: string | undefined; url?: string | undefined },
    respond: (status: PageStatus) => void,
  ) => {
    // Only this extension's own pages (the popup) may talk to us.
    if (sender.id !== browser.runtime.id || !sender.url?.startsWith(browser.runtime.getURL("/"))) {
      return;
    }
    const message = pageMessageSchema.safeParse(raw);
    if (!message.success) return;
    if (message.data.type === "adjust") controller?.setAdjusting(message.data.on);
    respond({ adapter: session?.id ?? null, adjusting: controller?.isAdjusting() ?? false });
  };
  const stop = () => {
    browser.storage.onChanged.removeListener(onStorage);
    browser.runtime.onMessage.removeListener(onMessage);
    controller?.dispose();
    (globalThis as Guarded)[GUARD] = false;
  };
  browser.storage.onChanged.addListener(onStorage);
  browser.runtime.onMessage.addListener(onMessage);
  await refresh();
}

export default defineUnlistedScript(() => start());

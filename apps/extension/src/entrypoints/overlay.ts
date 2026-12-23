// Injected into a page ONLY after the user turned the extension on for that site (see background.ts).
// Unlisted script: it has no `matches` of its own, so the manifest asks for no host access here.
import { browser } from "wxt/browser";
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { type Controller, createController } from "../overlay/controller";
import { connectAdapter } from "../services/registry";
import { translator } from "../shared/i18n";
import { type PageStatus, pageMessageSchema } from "../shared/messages";
import { readSettings, readSite, SETTINGS_KEY, siteKey, writeSite } from "../shared/settings";
import { siteOrigin } from "../shared/sites";

const GUARD = Symbol.for("lumiglot.overlay.running");
type Guarded = typeof globalThis & { [GUARD]?: boolean };
const guarded = globalThis as Guarded;

function buildController(origin: string): Controller | null {
  const session = connectAdapter(document);
  if (!session) return null;
  const t = translator();
  return createController({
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
      // One write, started at once (a page that is going away cannot finish a read first). This script only runs while the site is on.
      void writeSite(origin, { enabled: true, placement });
    },
  });
}

/** Only this extension's own pages (the popup) may talk to the content script. */
function fromOurPage(sender: { id?: string | undefined; url?: string | undefined }): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL("/"));
}

async function start(): Promise<void> {
  const origin = siteOrigin(location.href);
  // Set before the first await: the registered script and the injection can start together.
  if (origin === null || guarded[GUARD]) return;
  guarded[GUARD] = true;
  if (!(await readSite(origin)).enabled) {
    guarded[GUARD] = false; // Not turned on for this site: add nothing to the page.
    return;
  }
  const controller = buildController(origin);

  const refresh = async () => {
    const [settings, site] = await Promise.all([readSettings(), readSite(origin)]);
    if (!site.enabled) return stop();
    controller?.update(settings, site);
  };
  const onStorage = (changes: Record<string, unknown>, area: string) => {
    if (area === "local" && (SETTINGS_KEY in changes || siteKey(origin) in changes)) void refresh();
  };
  const onMessage = (
    raw: unknown,
    sender: { id?: string | undefined; url?: string | undefined },
    respond: (status: PageStatus) => void,
  ) => {
    if (!fromOurPage(sender)) return;
    const message = pageMessageSchema.safeParse(raw);
    if (!message.success) return;
    if (message.data.type === "adjust") controller?.setAdjusting(message.data.on);
    respond({
      adapter: controller ? controller.adapterId : null,
      adjusting: controller?.isAdjusting() ?? false,
    });
  };
  function stop() {
    browser.storage.onChanged.removeListener(onStorage);
    browser.runtime.onMessage.removeListener(onMessage);
    controller?.dispose();
    guarded[GUARD] = false;
  }
  browser.storage.onChanged.addListener(onStorage);
  browser.runtime.onMessage.addListener(onMessage);
  await refresh();
}

export default defineUnlistedScript(() => start());

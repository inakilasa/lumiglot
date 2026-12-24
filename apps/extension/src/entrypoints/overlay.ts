// Injected into a page ONLY after the user turned the extension on for that site (see background.ts).
// Unlisted script: it has no `matches` of its own, so the manifest asks for no host access here.
import { browser } from "wxt/browser";
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { type Controller, createController } from "../overlay/controller";
import { createDataClient } from "../overlay/data-client";
import { cannotHoldChildren } from "../overlay/layer";
import { listenText } from "../overlay/listen-text";
import { OwnWiring } from "../overlay/own-wiring";
import { withOwnSubtitles } from "../own/own-session";
import { connectAdapter } from "../services/registry";
import { type MessageKey, pickLanguage, translator } from "../shared/i18n";
import { type PageStatus, pageMessageSchema } from "../shared/messages";
import { readSettings, readSite, SETTINGS_KEY, siteKey, writeSite } from "../shared/settings";
import { siteOrigin } from "../shared/sites";

const POS_KEYS: Record<string, MessageKey | undefined> = {
  n: "pos.n",
  v: "pos.v",
  adj: "pos.adj",
  adv: "pos.adv",
  prep: "pos.prep",
  conj: "pos.conj",
  pron: "pos.pron",
  det: "pos.det",
  intj: "pos.intj",
};

const GUARD = Symbol.for("lumiglot.overlay.running");
type Guarded = typeof globalThis & { [GUARD]?: boolean };
const guarded = globalThis as Guarded;

function buildController(origin: string): { controller: Controller; wiring: OwnWiring } | null {
  const adapter = connectAdapter(document);
  if (!adapter) return null;
  const t = translator();
  const lang = pickLanguage(browser.i18n.getUILanguage());
  let controller: Controller | null = null;
  const wiring = new OwnWiring({
    doc: document,
    video: () => {
      const element = adapter.videoElement();
      return element instanceof HTMLVideoElement ? element : null;
    },
    showListen: (status) =>
      controller?.setBanner(
        status ? listenText(status, t, lang) : null,
        status?.phase === "listening",
      ),
  });
  const session = withOwnSubtitles(adapter, wiring.own);
  controller = createController({
    doc: document,
    session,
    onStopListening: () => wiring.stopPressed(),
    data: createDataClient(),
    notices: {
      noNativeTrack: t("notice.noNativeTrack"),
      noDictionary: t("notice.noDictionary"),
      dictionaryFailed: t("notice.dictionaryFailed"),
      dictionaryLoading: t("notice.dictionaryLoading"),
      glossLangDiffers: t("notice.glossLangDiffers"),
      captionsOff: t("notice.captionsOff"),
      noCaptions: t("notice.noCaptions"),
      live: t("notice.live"),
      inFrame: t("notice.inFrame"),
      unreadable: t("notice.unreadable"),
      noSubtitles: t("notice.noSubtitles"),
    },
    glossHint: t("notice.glossLangDiffers"),
    panelLabels: {
      region: t("panel.region"),
      loading: t("panel.loading"),
      notFound: t("panel.notFound"),
      unavailable: t("panel.unavailable"),
      failed: t("panel.failed"),
      expression: t("panel.expression"),
      save: t("panel.save"),
      saved: t("panel.saved"),
      saving: t("panel.saving"),
      saveFailed: t("panel.saveFailed"),
      close: t("panel.close"),
      attribution: t("panel.attribution"),
      pos: (pos) => (POS_KEYS[pos] ? t(POS_KEYS[pos]) : pos),
    },
    labels: {
      label: t("box.label"),
      sample: t("box.sample"),
      reset: t("box.reset"),
      resizeLeft: t("box.resizeLeft"),
      resizeRight: t("box.resizeRight"),
      stop: t("box.stopListening"),
    },
    savePlacement: (placement) => {
      // One write, started at once (a page that is going away cannot finish a read first). This script only runs while the site is on.
      void writeSite(origin, { enabled: true, placement });
    },
  });
  return { controller, wiring };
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
  const built = buildController(origin);
  const controller = built?.controller ?? null;
  const wiring = built?.wiring ?? null;
  // Remembered for this page: after leaving full screen the popup can still explain what happened.
  let sawBareFullscreen = false;
  // The event's target is the element that went (or left) full screen: a very short visit is caught too.
  const onFullscreen = (event: Event) => {
    sawBareFullscreen ||= cannotHoldChildren(event.target instanceof Element ? event.target : null);
  };
  document.addEventListener("fullscreenchange", onFullscreen);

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
    respond: (reply: PageStatus | unknown) => void,
  ) => {
    if (!fromOurPage(sender)) return;
    if (wiring?.handle(raw, respond)) return true;
    const message = pageMessageSchema.safeParse(raw);
    if (!message.success) return;
    if (message.data.type === "adjust") controller?.setAdjusting(message.data.on);
    sawBareFullscreen ||= controller?.bareFullscreen() ?? false;
    respond({
      adapter: controller ? controller.adapterId : null,
      adjusting: controller?.isAdjusting() ?? false,
      bareFullscreen: sawBareFullscreen,
      own: wiring?.status() ?? null,
    });
  };
  function stop() {
    browser.storage.onChanged.removeListener(onStorage);
    browser.runtime.onMessage.removeListener(onMessage);
    document.removeEventListener("fullscreenchange", onFullscreen);
    wiring?.dispose();
    controller?.dispose({ discardPendingPlacement: true });
    guarded[GUARD] = false;
  }
  browser.storage.onChanged.addListener(onStorage);
  browser.runtime.onMessage.addListener(onMessage);
  await refresh();
}

export default defineUnlistedScript(() => start());

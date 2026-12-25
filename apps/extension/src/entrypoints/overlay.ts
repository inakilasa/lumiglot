// Injected into a page ONLY after the user turned the extension on for that site (see background.ts),
// and into another site's frame the user allowed inside that page (docs/adr/0014). Every running copy
// asks the background whether the box is its own: one box per tab.
// Unlisted script: it has no `matches` of its own, so the manifest asks for no host access here.
import { browser } from "wxt/browser";
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { openClaim } from "../overlay/box-claim";
import { type Controller, createController } from "../overlay/controller";
import { createDataClient } from "../overlay/data-client";
import { cannotHoldChildren } from "../overlay/layer";
import { listenText } from "../overlay/listen-text";
import { OwnWiring } from "../overlay/own-wiring";
import { frameScope, hasFilmVideo, type PageScope, topScope } from "../overlay/page-scope";
import { withOwnSubtitles } from "../own/own-session";
import { MIN_FILM_AREA } from "../services/generic-video";
import { connectAdapter, specificAdapterMatches } from "../services/registry";
import { type MessageKey, pickLanguage, translator } from "../shared/i18n";
import { type PageStatus, pageMessageSchema } from "../shared/messages";
import { readSettings, readSite, SETTINGS_KEY } from "../shared/settings";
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

interface Built {
  controller: Controller;
  wiring: OwnWiring;
}

function buildController(scope: PageScope, inFrame: boolean): Built | null {
  const adapter = connectAdapter(document, inFrame);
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
    savePlacement: (placement) => scope.savePlacement(placement),
  });
  return { controller, wiring };
}

/** Only this extension's own pages (the popup) may talk to the content script. */
function fromOurPage(sender: { id?: string | undefined; url?: string | undefined }): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL("/"));
}

type Respond = (reply: PageStatus | unknown) => void;

/** One running copy: in the top page or in an allowed frame. */
function run(origin: string, isTop: boolean): void {
  let scope: PageScope | null = null;
  let built: Built | null = null;
  // Remembered for this page: after leaving full screen the popup can still explain what happened.
  let sawBareFullscreen = false;
  // The event's target is the element that went (or left) full screen: a very short visit is caught too.
  const onFullscreen = (event: Event) => {
    sawBareFullscreen ||= cannotHoldChildren(event.target instanceof Element ? event.target : null);
  };
  const refresh = async () => {
    if (!scope) return;
    const [settings, site] = await Promise.all([readSettings(), scope.read()]);
    if (!site) return stop();
    built?.controller.update(settings, site);
  };
  const setOwner = (yours: boolean) => {
    if (yours && !built && scope) {
      built = buildController(scope, !isTop);
      void refresh();
    } else if (!yours && built) {
      built.wiring.dispose();
      built.controller.dispose();
      built = null;
    }
  };
  const claim = openClaim({
    hasVideo: () =>
      (isTop && specificAdapterMatches(document)) || hasFilmVideo(document, MIN_FILM_AREA),
    onWelcome: (page) => {
      scope = isTop ? topScope(origin) : frameScope(page, origin);
      void refresh();
    },
    onOwner: setOwner,
    onEnd: () => stop(),
  });
  const onStorage = (changes: Record<string, unknown>, area: string) => {
    if (area === "local" && scope && (SETTINGS_KEY in changes || scope.key in changes))
      void refresh();
  };
  const onMessage = (raw: unknown, sender: { id?: string; url?: string }, respond: Respond) => {
    // Only the copy holding the box answers (the popup asks that frame by its id).
    if (!fromOurPage(sender) || !built) return;
    return answerPopup(built, raw, respond, () => {
      sawBareFullscreen ||= built?.controller.bareFullscreen() ?? false;
      return sawBareFullscreen;
    });
  };
  function stop() {
    browser.storage.onChanged.removeListener(onStorage);
    browser.runtime.onMessage.removeListener(onMessage);
    document.removeEventListener("fullscreenchange", onFullscreen);
    claim.dispose();
    built?.wiring.dispose();
    built?.controller.dispose({ discardPendingPlacement: true });
    built = null;
    guarded[GUARD] = false;
  }
  document.addEventListener("fullscreenchange", onFullscreen);
  browser.storage.onChanged.addListener(onStorage);
  browser.runtime.onMessage.addListener(onMessage);
}

function answerPopup(
  built: Built,
  raw: unknown,
  respond: Respond,
  bareFullscreen: () => boolean,
): true | undefined {
  if (built.wiring.handle(raw, respond)) return true;
  const message = pageMessageSchema.safeParse(raw);
  if (!message.success) return;
  if (message.data.type === "adjust") built.controller.setAdjusting(message.data.on);
  respond({
    adapter: built.controller.adapterId,
    adjusting: built.controller.isAdjusting(),
    bareFullscreen: bareFullscreen(),
    own: built.wiring.status(),
  });
}

async function start(): Promise<void> {
  const origin = siteOrigin(location.href);
  // Set before the first await: the registered script and the injection can start together.
  if (origin === null || guarded[GUARD]) return;
  guarded[GUARD] = true;
  const isTop = window === window.top;
  // The top page of a site that is off: add nothing. A frame asks the background (it knows the tab's page).
  if (isTop && !(await readSite(origin)).enabled) {
    guarded[GUARD] = false;
    return;
  }
  run(origin, isTop);
}

export default defineUnlistedScript(() => start());

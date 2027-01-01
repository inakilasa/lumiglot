// Injected into a page ONLY after the user turned the extension on for that site (see background.ts),
// and into another site's frame the user allowed inside that page (docs/adr/0014). Every running copy
// asks the background whether the box is its own: one box per tab.
// Unlisted script: it has no `matches` of its own, so the manifest asks for no host access here.
import { browser } from "wxt/browser";
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { openClaim } from "../overlay/box-claim";
import { BoxHolder, type Built } from "../overlay/box-holder";
import { type Controller, createController } from "../overlay/controller";
import { createDataClient } from "../overlay/data-client";
import { cannotHoldChildren } from "../overlay/layer";
import { createLinkFeed } from "../overlay/link-feed";
import { listenText } from "../overlay/listen-text";
import { overlayTexts } from "../overlay/overlay-texts";
import { OwnWiring } from "../overlay/own-wiring";
import { frameScope, hasFilmVideo, type PageScope, topScope } from "../overlay/page-scope";
import { withOwnSubtitles } from "../own/own-session";
import { MIN_FILM_AREA } from "../services/generic-video";
import { connectAdapter, specificAdapterMatches } from "../services/registry";
import { pickLanguage, translator } from "../shared/i18n";
import { type PageStatus, pageMessageSchema } from "../shared/messages";
import { readSite, SETTINGS_KEY } from "../shared/settings";
import { siteOrigin } from "../shared/sites";

const GUARD = Symbol.for("lumiglot.overlay.running");
type Guarded = typeof globalThis & { [GUARD]?: boolean };
const guarded = globalThis as Guarded;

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
    ...overlayTexts(t),
    savePlacement: (placement) => scope.savePlacement(placement),
  });
  // Feeds the background only while this tab is shared with the phone (M8-T5a).
  const feed = createLinkFeed(session, (message) => browser.runtime.sendMessage(message));
  return { controller, wiring, feed };
}

/** Only this extension's own pages (the popup) may talk to the content script. */
function fromOurPage(sender: { id?: string | undefined; url?: string | undefined }): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL("/"));
}

type Respond = (reply: PageStatus | unknown) => void;

/** One running copy: in the top page or in an allowed frame. */
function run(origin: string, isTop: boolean): void {
  const holder = new BoxHolder(
    (scope) => buildController(scope, !isTop),
    () => stop(),
  );
  // Remembered for this page: after leaving full screen the popup can still explain what happened.
  let sawBareFullscreen = false;
  // The event's target is the element that went (or left) full screen: a very short visit is caught too.
  const onFullscreen = (event: Event) => {
    sawBareFullscreen ||= cannotHoldChildren(event.target instanceof Element ? event.target : null);
  };
  const claim = openClaim({
    hasVideo: () =>
      (isTop && specificAdapterMatches(document)) || hasFilmVideo(document, MIN_FILM_AREA),
    onWelcome: (page) => holder.setScope(isTop ? topScope(origin) : frameScope(page, origin)),
    onOwner: (yours) => holder.setOwner(yours),
    onEnd: () => stop(),
  });
  const onStorage = (changes: Record<string, unknown>, area: string) => {
    const key = holder.key;
    if (area === "local" && key && (SETTINGS_KEY in changes || key in changes))
      void holder.refresh();
  };
  const onMessage = (raw: unknown, sender: { id?: string; url?: string }, respond: Respond) => {
    const built = holder.built;
    // Only the copy holding the box answers (the popup asks that frame by its id).
    if (!fromOurPage(sender) || !built) return;
    return answerPopup(built, raw, respond, () => {
      sawBareFullscreen ||= built.controller.bareFullscreen();
      return sawBareFullscreen;
    });
  };
  function stop() {
    browser.storage.onChanged.removeListener(onStorage);
    browser.runtime.onMessage.removeListener(onMessage);
    document.removeEventListener("fullscreenchange", onFullscreen);
    claim.dispose();
    holder.dispose();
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
  if (built.feed.handle(raw, respond)) return true;
  if (built.wiring.handle(raw, respond)) return true;
  const message = pageMessageSchema.safeParse(raw);
  if (!message.success) return;
  if (message.data.type === "adjust") built.controller.setAdjusting(message.data.on);
  respond({
    adapter: built.controller.adapterId,
    adjusting: built.controller.isAdjusting(),
    bareFullscreen: bareFullscreen(),
    own: built.wiring.status(),
    title: built.controller.title(),
    lang: built.controller.language(),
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

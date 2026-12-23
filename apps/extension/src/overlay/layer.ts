// The element that carries the overlay: a custom element in the page's own document, in the TOP
// LAYER (popover), so it sits above the full-screen element too. All its layout is inline
// `!important`, which wins over any page stylesheet; what is inside lives in a shadow root.

const HOST_STYLE = [
  "all: initial",
  "display: block",
  "position: fixed",
  "inset: 0",
  "width: 100%",
  "height: 100%",
  "margin: 0",
  "padding: 0",
  "border: 0",
  "background: none",
  "overflow: visible",
  "pointer-events: none",
  "visibility: visible",
  "opacity: 1",
  "transform: none",
  "filter: none",
  "clip-path: none",
  "contain: none",
  "z-index: 2147483647",
]
  .map((rule) => `${rule} !important`)
  .join("; ");

// Everything that happens inside the box stays inside it: a player (YouTube) listens for clicks, double
// clicks and keys on its own container, which holds our host while full screen. Handlers inside the box
// run first (they are deeper); this only stops what is left from travelling on to the page.
const KEPT_FROM_PAGE = [
  "click",
  "dblclick",
  "mousedown",
  "mouseup",
  "pointerdown",
  "pointerup",
  "touchstart",
  "touchend",
  "contextmenu",
  "keydown",
  "keyup",
  "keypress",
] as const;
const keepFromPage = (event: Event) => event.stopPropagation();

export interface Layer {
  host: HTMLElement;
  root: ShadowRoot;
  /** Put the host back in the page and in the top layer if the page removed it or full screen buried it. */
  ensureOnTop(): void;
  /** Something that cannot hold the box (a bare <video>) is full screen right now. */
  bareFullscreen(): boolean;
  remove(): void;
}

function showInTopLayer(host: HTMLElement): void {
  if (typeof host.showPopover !== "function") return;
  try {
    if (host.matches(":popover-open")) host.hidePopover();
    host.showPopover();
  } catch {
    // Not connected yet or already shown: the next call tries again.
  }
}

// While something is full screen the browser leaves only that element and its descendants
// interactive: our host must live inside it. A bare <video> or <iframe> cannot hold children;
// then the box stays in the document (visible, not clickable) rather than disappearing.
const CANNOT_HOLD_CHILDREN = new Set([
  "VIDEO",
  "IFRAME",
  "IMG",
  "CANVAS",
  "AUDIO",
  "OBJECT",
  "EMBED",
]);

/** True for elements that cannot hold the box (a bare <video>): the box has no place in their full screen. */
export const cannotHoldChildren = (element: Element | null): boolean =>
  element !== null && CANNOT_HOLD_CHILDREN.has(element.tagName);

function parentFor(doc: Document): Element {
  const full = doc.fullscreenElement;
  return full && !CANNOT_HOLD_CHILDREN.has(full.tagName) ? full : doc.documentElement;
}

export function createLayer(doc: Document): Layer {
  const host = doc.createElement("lumiglot-overlay");
  host.setAttribute("popover", "manual");
  host.setAttribute("style", HOST_STYLE);
  // Closed in real builds: the page cannot reach into the box or the word panel (the saved word, the
  // dictionary entry on screen). The test builds open it so the tests can look inside.
  const root = host.attachShadow({ mode: __OPEN_SHADOW__ ? "open" : "closed" });
  let inTopLayer = false;

  const ensureOnTop = () => {
    const parent = parentFor(doc);
    if (host.parentNode !== parent) {
      parent.append(host);
      inTopLayer = false;
    }
    if (host.getAttribute("style") !== HOST_STYLE) host.setAttribute("style", HOST_STYLE);
    if (!inTopLayer) {
      showInTopLayer(host);
      inTopLayer = true;
    }
  };
  // A full-screen element is added to the top layer after us and would cover us: show us again.
  const onFullscreenChange = () => {
    inTopLayer = false;
    ensureOnTop();
  };
  doc.addEventListener("fullscreenchange", onFullscreenChange);
  for (const type of KEPT_FROM_PAGE) root.addEventListener(type, keepFromPage);
  return {
    host,
    root,
    ensureOnTop,
    bareFullscreen() {
      return cannotHoldChildren(doc.fullscreenElement);
    },
    remove() {
      doc.removeEventListener("fullscreenchange", onFullscreenChange);
      for (const type of KEPT_FROM_PAGE) root.removeEventListener(type, keepFromPage);
      host.remove();
    },
  };
}

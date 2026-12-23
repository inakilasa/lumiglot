// Ties one adapter session to the box: follows the video, shows the cue at the film time,
// remembers the place per site. No page text ever becomes HTML.
import { activeCueIndex } from "@lumiglot/subtitles";
import type { AdapterSession } from "../services/adapter";
import type { Settings, SiteState } from "../shared/settings";
import { type BoxLabels, createBox } from "./box";
import { bindBoxInput } from "./box-input";
import { createLayer } from "./layer";
import { createLayout } from "./layout";
import { type Placement, placementFromRect } from "./placement";

export interface ControllerDeps {
  doc: Document;
  session: AdapterSession;
  labels: BoxLabels;
  /** Remember (or forget, with undefined) the place for this site. */
  savePlacement(placement: Placement | undefined): void;
}

const TICK_MS = 100;
const SAVE_DELAY_MS = 300;
const NOTHING_SHOWN = "\u0000";

export interface Controller {
  readonly adapterId: string;
  update(settings: Settings, site: SiteState): void;
  setAdjusting(on: boolean): void;
  isAdjusting(): boolean;
  dispose(): void;
}

export function createController(deps: ControllerDeps): Controller {
  const { doc, session } = deps;
  const win = doc.defaultView ?? window;
  const layer = createLayer(doc);
  const view = createBox(layer, deps.labels);
  const layout = createLayout(win, session, layer, view);
  let adjusting = false;
  let shownText = NOTHING_SHOWN;
  let saveTimer: number | undefined;

  const showCue = () => {
    const time = session.timeMs();
    const cues = session.cues();
    const index = time === null ? -1 : activeCueIndex(cues, time);
    const text = index >= 0 ? (cues[index]?.text ?? "") : "";
    if (`${text}|${adjusting}` === shownText) return;
    shownText = `${text}|${adjusting}`;
    view.setLines(text === "" ? [] : text.split("\n"), adjusting);
    layout.run();
  };

  // Keys repeat fast: keep the place here and write it once the user pauses.
  let waiting: { placement: Placement | undefined } | undefined;
  const flush = () => {
    win.clearTimeout(saveTimer);
    saveTimer = undefined;
    if (waiting) deps.savePlacement(waiting.placement);
    waiting = undefined;
  };
  const remember = (placement: Placement | undefined) => {
    layout.stored = placement;
    waiting = { placement };
    win.clearTimeout(saveTimer);
    saveTimer = win.setTimeout(flush, SAVE_DELAY_MS);
  };
  win.addEventListener("pagehide", flush);

  const input = bindBoxInput(view, {
    current() {
      const area = layout.area();
      return area ? { box: layout.currentBox(area), ...area } : null;
    },
    preview(rect) {
      layout.preview = rect;
      layout.run();
    },
    commit(rect) {
      layout.preview = undefined;
      const area = layout.area();
      if (area) remember(placementFromRect(rect, area.video));
      layout.run();
    },
    reset() {
      layout.preview = undefined;
      remember(undefined);
      layout.run();
    },
  });

  const relayout = () => layout.run();
  const opts = { capture: true, passive: true } as const;
  win.addEventListener("scroll", relayout, opts);
  win.addEventListener("resize", relayout, opts);
  doc.addEventListener("fullscreenchange", relayout);
  const unsubscribe = session.onChange(() => {
    shownText = NOTHING_SHOWN;
    showCue();
    layout.run();
  });
  const observer = new ResizeObserver(relayout);
  const videoElement = session.videoElement();
  if (videoElement) observer.observe(videoElement);
  // Layout shifts nobody tells us about (a player that animates, an ad): look again a few times a second.
  const timer = win.setInterval(() => {
    showCue();
    layout.run();
  }, TICK_MS);

  return {
    adapterId: session.id,
    update(settings, site) {
      layout.settings = settings;
      // While a save is waiting the local place is newer than what storage says.
      if (saveTimer === undefined) layout.stored = site.placement;
      layout.preview = undefined;
      showCue();
      layout.run();
    },
    setAdjusting(on) {
      adjusting = on;
      view.setAdjusting(on);
      shownText = NOTHING_SHOWN;
      showCue();
    },
    isAdjusting: () => adjusting,
    dispose() {
      win.clearInterval(timer);
      win.removeEventListener("pagehide", flush);
      flush();
      observer.disconnect();
      unsubscribe();
      input();
      win.removeEventListener("scroll", relayout, opts);
      win.removeEventListener("resize", relayout, opts);
      doc.removeEventListener("fullscreenchange", relayout);
      layer.remove();
      session.dispose();
    },
  };
}

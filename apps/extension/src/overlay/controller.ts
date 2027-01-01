// Ties one adapter session to the box: follows the video, shows the cue at the film time (by mode),
// opens the word panel, remembers the place per site. No page text ever becomes HTML.
import { readsGlosses } from "@lumiglot/nlp";
import { filmColour } from "@lumiglot/ui";
import type { AdapterSession } from "../services/adapter";
import type { Settings, SiteState } from "../shared/settings";
import { type BoxLabels, createBox } from "./box";
import { bindBoxInput, bindPanelInput } from "./box-input";
import { createPresenter, type NoticeTexts, type Presented } from "./content";
import type { DataClient } from "./data-client";
import { addBoxFont } from "./font";
import { createLayer } from "./layer";
import { createLayout } from "./layout";
import { type Placement, placementFromRect } from "./placement";
import { createPlacementSaver } from "./placement-saver";
import { createWordFlow } from "./word-flow";
import { createPanel, type PanelLabels } from "./word-panel";

export interface ControllerDeps {
  doc: Document;
  session: AdapterSession;
  data: DataClient;
  labels: BoxLabels;
  panelLabels: PanelLabels;
  notices: NoticeTexts;
  /** Said in the panel when the glosses are not in the learner's language. */
  glossHint: string;
  /** Remember (or forget, with undefined) the place for this site. */
  savePlacement(placement: Placement | undefined): void;
  /** The stop button of the listening line was pressed (M8-T4). */
  onStopListening?(): void;
}

const TICK_MS = 100;
const NOTHING_SHOWN = "\u0000";

export interface Controller {
  readonly adapterId: string;
  update(settings: Settings, site: SiteState): void;
  setAdjusting(on: boolean): void;
  isAdjusting(): boolean;
  /** A bare <video> is full screen right now: the box has nowhere to live. */
  bareFullscreen(): boolean;
  /** The film's name, as the page gives it. */
  title(): string | null;
  /** The language of its subtitles. */
  language(): string;
  /** The listening line above the subtitles; null removes it. */
  setBanner(text: string | null, stoppable: boolean): void;
  dispose(options?: { discardPendingPlacement?: boolean }): void;
}

export function createController(deps: ControllerDeps): Controller {
  const { doc, session } = deps;
  const win = doc.defaultView ?? window;
  const layer = createLayer(doc);
  const view = createBox(layer, deps.labels);
  const panel = createPanel(layer, deps.panelLabels);
  const removeFont = addBoxFont(doc);
  const layout = createLayout(win, session, layer, view);
  const saver = createPlacementSaver(win, deps.savePlacement);
  let settings = layout.settings;
  let adjusting = false;
  let shownKey = NOTHING_SHOWN;
  let presented: Presented | undefined;
  let disposed = false;

  const presenter = createPresenter(session, deps.data, deps.notices, () => showCue());
  const showCue = () => {
    if (disposed) return;
    presented = presenter.present(settings);
    const key = `${presented.key}|${adjusting}`;
    if (key === shownKey) return;
    shownKey = key;
    view.setContent(presented.content, session.language(), adjusting);
    layout.run();
  };

  layout.afterPlace = (box, area) => {
    if (box && area) panel.place(box, area.bounds);
    panel.element.style.visibility = box ? "" : "hidden";
  };
  const words = createWordFlow({
    session,
    data: deps.data,
    panel,
    settings: () => settings,
    glossHint: (now) => (readsGlosses(now.nativeLang, session.language()) ? null : deps.glossHint),
    changed: () => layout.run(),
    fallbackFocus: () => view.element.focus(),
  });
  const onStop = (event: Event) => {
    if (event.isTrusted) deps.onStopListening?.();
  };
  view.stopButton.addEventListener("click", onStop);
  const unbindPanel = bindPanelInput(layer.root, panel, {
    save: words.save,
    savePhrase: words.savePhrase,
    close: words.close,
  });

  const remember = (placement: Placement | undefined) => {
    layout.stored = placement;
    saver.remember(placement);
  };
  win.addEventListener("pagehide", saver.flush);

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
    tap: (word) => words.open(word, presented?.cueText ?? "", presented?.timeMs ?? null),
  });

  const relayout = () => {
    if (!disposed) layout.run();
  };
  const opts = { capture: true, passive: true } as const;
  win.addEventListener("scroll", relayout, opts);
  win.addEventListener("resize", relayout, opts);
  doc.addEventListener("fullscreenchange", relayout);
  const observer = new ResizeObserver(relayout);
  let observed: Element | null = null;
  // The adapter may follow another video (a page that swaps players): watch the one in use.
  const observeVideo = () => {
    const element = session.videoElement();
    if (element === observed) return;
    observer.disconnect();
    observed = element;
    if (element) observer.observe(element);
  };
  observeVideo();
  const title = () => session.title()?.slice(0, 200) ?? null;
  const paintFilm = () => {
    const colour = filmColour(title() ?? undefined);
    view.setFilm(colour);
    panel.setFilm(colour);
  };
  paintFilm();
  const unsubscribe = session.onChange(() => {
    observeVideo();
    paintFilm();
    shownKey = NOTHING_SHOWN;
    showCue();
    layout.run();
  });
  // Layout shifts nobody tells us about (a player that animates, an ad): look again a few times a second.
  const timer = win.setInterval(() => {
    showCue();
    layout.run();
  }, TICK_MS);

  return {
    adapterId: session.id,
    update(next, site) {
      if (disposed) return; // a refresh that finished after turning off
      if (
        next.level !== settings.level ||
        next.levelFr !== settings.levelFr ||
        next.levelIt !== settings.levelIt ||
        next.levelEs !== settings.levelEs ||
        next.nativeLang !== settings.nativeLang
      )
        presenter.reset();
      session.setLearnerLanguage?.(next.nativeLang);
      settings = next;
      layout.settings = next;
      if (!saver.waiting()) layout.stored = site.placement;
      layout.preview = undefined;
      shownKey = NOTHING_SHOWN;
      showCue();
      layout.run();
    },
    setAdjusting(on) {
      adjusting = on;
      view.setAdjusting(on);
      shownKey = NOTHING_SHOWN;
      showCue();
    },
    isAdjusting: () => adjusting,
    bareFullscreen: () => layer.bareFullscreen(),
    title,
    language: () => session.language(),
    setBanner(text, stoppable) {
      if (disposed) return;
      view.setBanner(text, stoppable);
      layout.run();
    },
    dispose(options) {
      disposed = true;
      presenter.dispose();
      win.clearInterval(timer);
      win.removeEventListener("pagehide", saver.flush);
      // Turned off from the popup: a place saved a moment ago must not write the site back on.
      if (options?.discardPendingPlacement) saver.cancel();
      else saver.flush();
      words.close();
      observer.disconnect();
      unsubscribe();
      input();
      unbindPanel();
      view.stopButton.removeEventListener("click", onStop);
      win.removeEventListener("scroll", relayout, opts);
      win.removeEventListener("resize", relayout, opts);
      doc.removeEventListener("fullscreenchange", relayout);
      layer.remove();
      removeFont();
      session.dispose();
    },
  };
}

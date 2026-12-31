// The subtitle box: DOM and rendering only. Text goes in with textContent, never as HTML.
import { segmentLine } from "@lumiglot/nlp";
import type { FilmColour } from "@lumiglot/ui";
import { BOX_CSS } from "./box-styles";
import type { BoxContent } from "./content";
import type { Layer } from "./layer";
import { LOOK_CSS } from "./look";
import type { Rect } from "./placement";

export interface BoxLabels {
  label: string;
  sample: string;
  reset: string;
  resizeLeft: string;
  resizeRight: string;
  stop: string;
}

export interface ClickedWord {
  text: string;
  /** The line it is in, and its offset in that line. */
  line: string;
  index: number;
  element: HTMLElement;
}

export interface BoxView {
  element: HTMLElement;
  leftEdge: HTMLElement;
  rightEdge: HTMLElement;
  resetButton: HTMLButtonElement;
  /** The listening line's stop button (M8-T4). */
  stopButton: HTMLButtonElement;
  /** A short status line above the subtitles (listening); null removes it. */
  setBanner(text: string | null, stoppable: boolean): void;
  /** Shows the content; with no original line it shows the sample while adjusting. */
  setContent(content: BoxContent, lang: string, sampleWhenEmpty: boolean): void;
  /** The word under a node of the box (a click, a key), if it is one. */
  wordAt(node: EventTarget | null): ClickedWord | null;
  setLook(look: { fontSizePx: number; backgroundOpacity: number }): void;
  /** The film's colour: the line in my language takes its light shade. */
  setFilm(colour: FilmColour): void;
  setAdjusting(on: boolean): void;
  setDragging(on: boolean): void;
  /** Width first, then measure: the height depends on how the text wraps. */
  setWidth(widthPx: number): number;
  place(rect: Rect): void;
  setHidden(hidden: boolean): void;
}

function makeEdge(doc: Document, side: "left" | "right", label: string): HTMLElement {
  const edge = doc.createElement("div");
  edge.className = "edge";
  edge.dataset.side = side;
  edge.setAttribute("role", "separator");
  edge.setAttribute("aria-label", label);
  return edge;
}

interface Dom {
  element: HTMLElement;
  text: HTMLElement;
  banner: HTMLElement;
  stopButton: HTMLButtonElement;
  leftEdge: HTMLElement;
  rightEdge: HTMLElement;
  resetButton: HTMLButtonElement;
}

function buildDom(layer: Layer, labels: BoxLabels): Dom {
  const doc = layer.host.ownerDocument;
  const style = doc.createElement("style");
  style.textContent = `${LOOK_CSS}${BOX_CSS}`;
  const element = doc.createElement("div");
  element.className = "box";
  element.tabIndex = 0;
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", labels.label);
  element.dataset.empty = "true";
  const text = doc.createElement("div");
  text.className = "text";
  const tools = doc.createElement("div");
  tools.className = "tools";
  const resetButton = doc.createElement("button");
  resetButton.type = "button";
  resetButton.textContent = labels.reset;
  tools.append(resetButton);
  const leftEdge = makeEdge(doc, "left", labels.resizeLeft);
  const rightEdge = makeEdge(doc, "right", labels.resizeRight);
  const banner = doc.createElement("div");
  banner.className = "banner";
  banner.setAttribute("role", "status");
  banner.hidden = true;
  const bannerText = doc.createElement("span");
  const stopButton = doc.createElement("button");
  stopButton.type = "button";
  stopButton.className = "stop";
  stopButton.textContent = labels.stop;
  banner.append(bannerText, stopButton);
  element.append(banner, text, tools, leftEdge, rightEdge);
  layer.root.append(style, element);
  return { element, text, banner, stopButton, leftEdge, rightEdge, resetButton };
}

function plainRow(doc: Document, className: string, content: string): HTMLElement {
  const row = doc.createElement("p");
  row.className = className;
  row.textContent = content;
  return row;
}

/** The original line, word by word (each word is a button that opens the word panel); everything else is plain text. */
function originalRow(doc: Document, line: string, lang: string): HTMLElement {
  const row = doc.createElement("p");
  row.className = "line original";
  for (const part of segmentLine(line, lang)) {
    if (!part.isWord) {
      row.append(doc.createTextNode(part.text));
      continue;
    }
    const word = doc.createElement("span");
    word.className = "w";
    word.tabIndex = 0;
    word.setAttribute("role", "button");
    word.dataset.index = String(part.index);
    word.textContent = part.text;
    row.append(word);
  }
  return row;
}

function renderRows(doc: Document, content: BoxContent, lang: string): HTMLElement[] {
  const rows = content.original.map((line) => originalRow(doc, line, lang));
  for (const line of content.native) rows.push(plainRow(doc, "line native", line));
  if (content.glosses.length > 0) {
    const text = content.glosses.map((g) => `${g.surface} = ${g.gloss}`).join("  ·  ");
    rows.push(plainRow(doc, "line gloss", text));
  }
  if (content.notice !== null) rows.push(plainRow(doc, "notice", content.notice));
  return rows;
}

export function createBox(layer: Layer, labels: BoxLabels): BoxView {
  const doc = layer.host.ownerDocument;
  const { element, text, banner, stopButton, leftEdge, rightEdge, resetButton } = buildDom(
    layer,
    labels,
  );
  let adjusting = false;
  let rowCount = 0;
  const markEmpty = () => {
    element.dataset.empty = String(rowCount === 0 && banner.hidden && !adjusting);
  };
  return {
    element,
    leftEdge,
    rightEdge,
    resetButton,
    stopButton,
    setBanner(value, stoppable) {
      banner.hidden = value === null;
      const label = banner.firstElementChild;
      if (label) label.textContent = value ?? "";
      stopButton.hidden = !stoppable;
      markEmpty();
    },
    setContent(content, lang, sampleWhenEmpty) {
      const rows = renderRows(doc, content, lang);
      if (rows.length === 0 && sampleWhenEmpty) rows.push(plainRow(doc, "line", labels.sample));
      text.replaceChildren(...rows);
      rowCount = rows.length;
      markEmpty();
    },
    wordAt(node) {
      const word = node instanceof Element ? node.closest<HTMLElement>(".w") : null;
      const line = word?.parentElement;
      if (!word || !line || !element.contains(word)) return null;
      return {
        text: word.textContent ?? "",
        line: line.textContent ?? "",
        index: Number(word.dataset.index),
        element: word,
      };
    },
    setLook({ fontSizePx, backgroundOpacity }) {
      element.style.setProperty("--font-size", `${fontSizePx}px`);
      element.style.setProperty("--bg", String(backgroundOpacity));
    },
    setFilm: (colour) => {
      element.dataset.film = colour;
    },
    setAdjusting(on) {
      adjusting = on;
      element.dataset.adjusting = String(on);
      if (on) element.dataset.empty = "false";
    },
    setDragging: (on) => {
      element.dataset.dragging = String(on);
    },
    setWidth(widthPx) {
      element.style.width = `${widthPx}px`;
      return element.getBoundingClientRect().height;
    },
    place(rect) {
      element.style.left = `${rect.left}px`;
      element.style.top = `${rect.top}px`;
    },
    setHidden(hidden) {
      element.style.display = hidden ? "none" : "";
    },
  };
}

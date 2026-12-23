// The subtitle box: DOM and rendering only. Text goes in with textContent, never as HTML.
import { BOX_CSS } from "./box-styles";
import type { Layer } from "./layer";
import type { Rect } from "./placement";

export interface BoxLabels {
  label: string;
  sample: string;
  reset: string;
  resizeLeft: string;
  resizeRight: string;
}

export interface BoxView {
  element: HTMLElement;
  leftEdge: HTMLElement;
  rightEdge: HTMLElement;
  resetButton: HTMLButtonElement;
  setLines(lines: readonly string[], sampleWhenEmpty: boolean): void;
  setLook(look: { fontSizePx: number; backgroundOpacity: number }): void;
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
  leftEdge: HTMLElement;
  rightEdge: HTMLElement;
  resetButton: HTMLButtonElement;
}

function buildDom(layer: Layer, labels: BoxLabels): Dom {
  const doc = layer.host.ownerDocument;
  const style = doc.createElement("style");
  style.textContent = BOX_CSS;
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
  resetButton.textContent = `↺ ${labels.reset}`;
  tools.append(resetButton);
  const leftEdge = makeEdge(doc, "left", labels.resizeLeft);
  const rightEdge = makeEdge(doc, "right", labels.resizeRight);
  element.append(text, tools, leftEdge, rightEdge);
  layer.root.append(style, element);
  return { element, text, leftEdge, rightEdge, resetButton };
}

export function createBox(layer: Layer, labels: BoxLabels): BoxView {
  const doc = layer.host.ownerDocument;
  const { element, text, leftEdge, rightEdge, resetButton } = buildDom(layer, labels);
  let adjusting = false;
  return {
    element,
    leftEdge,
    rightEdge,
    resetButton,
    setLines(lines, sampleWhenEmpty) {
      const shown = lines.length > 0 ? lines : sampleWhenEmpty ? [labels.sample] : [];
      text.replaceChildren(
        ...shown.map((line) => {
          const row = doc.createElement("p");
          row.className = "line";
          row.textContent = line;
          return row;
        }),
      );
      element.dataset.empty = String(shown.length === 0 && !adjusting);
    },
    setLook({ fontSizePx, backgroundOpacity }) {
      element.style.setProperty("--font-size", `${fontSizePx}px`);
      element.style.setProperty("--bg", String(backgroundOpacity));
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

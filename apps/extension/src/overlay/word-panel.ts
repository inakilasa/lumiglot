// The word panel: what a clicked word means (offline dictionary) and a button to save it.
// DOM only; everything that comes from the dictionary or the page goes in with textContent.
import type { FilmColour } from "@lumiglot/ui";
import type { LookupReply } from "../shared/messages";
import { PANEL_CSS } from "./box-styles";
import type { Layer } from "./layer";
import type { Rect } from "./placement";

export interface PanelLabels {
  region: string;
  loading: string;
  notFound: string;
  unavailable: string;
  failed: string;
  expression: string;
  save: string;
  /** "Save “turn it off”". */
  savePhrase(phrase: string): string;
  saved: string;
  saving: string;
  saveFailed: string;
  close: string;
  attribution: string;
  pos(pos: string): string;
}

export type SaveState = "idle" | "saving" | "saved" | "failed";

export interface PanelView {
  element: HTMLElement;
  saveButton: HTMLButtonElement;
  /** Shown when the word is part of an expression of the line. */
  phraseButton: HTMLButtonElement;
  closeButton: HTMLButtonElement;
  setFilm(colour: FilmColour): void;
  isOpen(): boolean;
  open(word: string): void;
  showLoading(): void;
  showEntries(reply: LookupReply, hint: string | null): void;
  setSaveState(state: SaveState): void;
  close(): void;
  /** Above the box, inside the visible picture (`bounds`), as tall as fits there (it scrolls beyond that). */
  place(box: Rect, bounds: Rect): void;
  focusFirst(): void;
}

const GAP = 8;
/** Room above the box for its hover tools ("back to the usual place"), which must stay clickable. */
const TOOLS_GAP = 54;
const MIN_HEIGHT = 140;
const MAX_WIDTH = 420;

function paragraph(doc: Document, className: string, text: string): HTMLElement {
  const p = doc.createElement("p");
  p.className = className;
  p.textContent = text;
  return p;
}

/** A cross, drawn: an icon needs no font. */
function crossIcon(doc: Document): SVGElement {
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 6l12 12M18 6L6 18");
  svg.append(path);
  return svg;
}

function entryRows(doc: Document, reply: LookupReply, labels: PanelLabels): HTMLElement[] {
  return reply.results.map((result) => {
    const article = doc.createElement("article");
    const head = doc.createElement("h3");
    head.textContent =
      result.kind === "expression" ? `${result.term} · ${labels.expression}` : result.term;
    const list = doc.createElement("ul");
    for (const [pos, glosses, defs] of result.senses) {
      const item = doc.createElement("li");
      const tag = doc.createElement("span");
      tag.className = "pos";
      tag.textContent = labels.pos(pos);
      const body = [glosses.join(", "), ...defs.map((d) => (glosses.length > 0 ? `— ${d}` : d))];
      item.append(tag, ` ${body.join(" ")}`);
      list.append(item);
    }
    article.append(head, list);
    return article;
  });
}

/** The expression the clicked word belongs to, as the line says it. */
export const phraseOf = (reply: LookupReply): string | undefined =>
  reply.results.find((result) => result.kind === "expression")?.text;

export function createPanel(layer: Layer, labels: PanelLabels): PanelView {
  const doc = layer.host.ownerDocument;
  const style = doc.createElement("style");
  style.textContent = PANEL_CSS;
  const element = doc.createElement("section");
  element.className = "panel on-field";
  element.hidden = true;
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", labels.region);
  const title = doc.createElement("p");
  title.className = "panel-title";
  const body = doc.createElement("div");
  body.className = "panel-body";
  body.setAttribute("aria-live", "polite");
  const actions = doc.createElement("div");
  actions.className = "panel-actions";
  const saveButton = doc.createElement("button");
  saveButton.type = "button";
  const phraseButton = doc.createElement("button");
  phraseButton.type = "button";
  const closeButton = doc.createElement("button");
  closeButton.type = "button";
  closeButton.className = "round";
  closeButton.setAttribute("aria-label", labels.close);
  closeButton.append(crossIcon(doc));
  const head = doc.createElement("div");
  head.className = "panel-head";
  head.append(title, closeButton);
  actions.append(saveButton, phraseButton);
  const credit = paragraph(doc, "attribution", labels.attribution);
  // Save before the meanings: however many there are, it stays in one place.
  element.append(head, actions, body, credit);
  layer.root.append(style, element);

  const view: PanelView = {
    element,
    saveButton,
    phraseButton,
    closeButton,
    setFilm: (colour) => {
      element.dataset.film = colour;
    },
    isOpen: () => !element.hidden,
    open(word) {
      title.textContent = word;
      element.hidden = false;
      phraseButton.hidden = true;
      view.setSaveState("idle");
      view.showLoading();
    },
    showLoading: () => body.replaceChildren(paragraph(doc, "hint", labels.loading)),
    showEntries(reply, hint) {
      const rows: HTMLElement[] = [];
      if (reply.status === "unavailable") rows.push(paragraph(doc, "hint", labels.unavailable));
      else if (reply.status === "failed") rows.push(paragraph(doc, "hint", labels.failed));
      else {
        if (hint !== null) rows.push(paragraph(doc, "hint", hint));
        if (reply.results.length === 0) rows.push(paragraph(doc, "hint", labels.notFound));
        rows.push(...entryRows(doc, reply, labels));
      }
      body.replaceChildren(...rows);
      const phrase = phraseOf(reply);
      phraseButton.hidden = phrase === undefined || saveButton.disabled;
      phraseButton.textContent = phrase === undefined ? "" : labels.savePhrase(phrase);
    },
    setSaveState(state) {
      saveButton.disabled = state === "saving" || state === "saved";
      phraseButton.disabled = saveButton.disabled;
      if (state === "saved") phraseButton.hidden = true;
      saveButton.textContent =
        state === "saving"
          ? labels.saving
          : state === "saved"
            ? `✓ ${labels.saved}`
            : state === "failed"
              ? labels.saveFailed
              : labels.save;
    },
    close() {
      element.hidden = true;
    },
    place(box, bounds) {
      if (element.hidden) return;
      const width = Math.min(MAX_WIDTH, bounds.width - 2 * GAP);
      element.style.width = `${width}px`;
      const room = box.top - TOOLS_GAP - GAP - bounds.top;
      element.style.maxHeight = `${Math.max(room, MIN_HEIGHT)}px`;
      const height = element.getBoundingClientRect().height;
      const left = Math.min(
        Math.max(box.left + box.width / 2 - width / 2, bounds.left + GAP),
        bounds.left + bounds.width - width - GAP,
      );
      // Always above the box (below it are the player's controls), and short enough to fit there.
      const top = Math.max(bounds.top + GAP, box.top - height - TOOLS_GAP);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    },
    focusFirst: () => (saveButton.disabled ? closeButton : saveButton).focus(),
  };
  return view;
}

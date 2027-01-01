// The learner's lines over the picture. Text only ever enters as text nodes.
import { lineParts } from "../shared/lines";
import type { Line, Mode } from "../shared/schemas";
import { LAYER_CSS } from "./styles";

export interface View {
  mode: Mode;
  line: Line | null;
  known: ReadonlySet<string>;
  /** A word the phone is showing on the big screen. */
  word: string | null;
  meaning: string | null;
}

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export class Layer {
  private readonly box = element("div", "lumiglot-layer");
  private drawn = "";

  constructor() {
    const style = document.createElement("style");
    style.textContent = LAYER_CSS;
    document.head.append(style);
    this.box.setAttribute("aria-hidden", "true");
  }

  show(view: View): void {
    // Jellyfin's own subtitles would sit under ours.
    document.documentElement.classList.toggle("lumiglot-on", view.mode !== "off");
    // Above Jellyfin's controls while they are shown.
    const controls = document.querySelector(
      ".videoOsdBottom:not(.videoOsdBottom-hidden):not(.hide)",
    );
    this.box.classList.toggle("lumiglot-raised", controls !== null);
    const state = JSON.stringify([view.mode, view.line, view.word, view.meaning, view.known.size]);
    if (state === this.drawn && this.box.isConnected) return;
    this.drawn = state;
    const parts: HTMLElement[] = [];
    if (view.word) parts.push(this.card(view.word, view.meaning ?? ""));
    if (view.line && view.mode !== "off") parts.push(...this.line(view.line, view));
    this.box.replaceChildren(...parts);
    if (!this.box.isConnected) document.body.append(this.box);
  }

  clear(): void {
    document.documentElement.classList.remove("lumiglot-on");
    this.drawn = "";
    this.box.remove();
  }

  private card(word: string, meaning: string): HTMLElement {
    const card = element("p", "lumiglot-card");
    card.append(element("strong", "", word), element("span", "", meaning));
    return card;
  }

  private line(line: Line, { mode, known }: View): HTMLElement[] {
    if (mode === "original") return [element("p", "lumiglot-original", line.text)];
    const original = element("p", "lumiglot-original");
    for (const part of lineParts(line, known)) {
      original.append(part.hard ? element("mark", "", part.text) : part.text);
    }
    if (mode === "dual") {
      return line.native ? [original, element("p", "lumiglot-native", line.native)] : [original];
    }
    const words = line.words.filter((word) => !known.has(word.key));
    if (words.length === 0) return [original];
    const list = element("p", "lumiglot-words");
    for (const word of words) {
      const item = element("span", "");
      item.append(element("strong", "", word.surface), ` ${word.gloss}`);
      list.append(item);
    }
    return [original, list];
  }
}

// The learner's lines over the picture. Text only ever enters as text nodes.
import { lineParts } from "../shared/lines";
import type { Line, Mode } from "../shared/schemas";
import type { WordCard } from "../shared/word-cards";
import { LAYER_CSS } from "./styles";

export interface View {
  mode: Mode;
  line: Line | null;
  /** Hard words on the screen now, also those of the lines just gone. */
  cards: readonly WordCard[];
  /** In the mode with two languages: the one of this line and those that are still read. */
  translations: readonly string[];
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

/** `replaceChildren`, which TV browsers before Chrome 86 do not have. */
export function refill(node: HTMLElement, parts: readonly Node[]): void {
  node.textContent = "";
  node.append(...parts);
}

export class Layer {
  private readonly box = element("div", "lumiglot-layer");
  private readonly side = element("div", "lumiglot-side");
  private drawn = "";

  constructor() {
    const style = document.createElement("style");
    style.textContent = LAYER_CSS;
    document.head.append(style);
    this.box.setAttribute("aria-hidden", "true");
    this.side.setAttribute("aria-hidden", "true");
  }

  show(view: View): void {
    // Jellyfin's own subtitles would sit under ours.
    document.documentElement.classList.toggle("lumiglot-on", view.mode !== "off");
    // Above Jellyfin's controls while they are shown.
    const controls = document.querySelector(
      ".videoOsdBottom:not(.videoOsdBottom-hidden):not(.hide)",
    );
    for (const part of [this.box, this.side]) {
      part.classList.toggle("lumiglot-raised", controls !== null);
    }
    const state = JSON.stringify([
      view.mode,
      view.line,
      view.translations,
      view.cards.map((card) => [card.key, card.place]),
      view.word,
      view.meaning,
      view.known.size,
    ]);
    if (state === this.drawn && this.box.isConnected) return;
    this.drawn = state;
    const parts: HTMLElement[] = [];
    if (view.word) parts.push(this.card(view.word, view.meaning ?? ""));
    if (view.line && view.mode !== "off") parts.push(this.line(view.line, view));
    parts.push(...view.translations.map((text) => element("p", "lumiglot-native", text)));
    refill(this.box, parts);
    refill(
      this.side,
      view.cards.map((card) => this.sideWord(card)),
    );
    if (!this.box.isConnected) document.body.append(this.side, this.box);
  }

  clear(): void {
    document.documentElement.classList.remove("lumiglot-on");
    this.drawn = "";
    this.box.remove();
    this.side.remove();
  }

  private card(word: string, meaning: string): HTMLElement {
    const card = element("p", "lumiglot-card");
    card.append(element("strong", "", word), element("span", "", meaning));
    return card;
  }

  private sideWord({ surface, gloss, place }: WordCard): HTMLElement {
    const item = element("p", "");
    item.style.bottom = `${place * 5.75}vh`;
    item.append(element("strong", "", surface), ` ${gloss}`);
    return item;
  }

  private line(line: Line, { mode, known }: View): HTMLElement {
    if (mode === "original") return element("p", "lumiglot-original", line.text);
    const original = element("p", "lumiglot-original");
    for (const part of lineParts(line, known)) {
      original.append(part.hard ? element("mark", "", part.text) : part.text);
    }
    return original;
  }
}

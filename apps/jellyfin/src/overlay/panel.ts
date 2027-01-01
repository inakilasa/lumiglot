// What to show under the film, and the code that turns the phone into the remote.
import { z } from "zod";
import { t } from "../shared/i18n";
import { qrPath } from "../shared/qr";
import { MODES } from "../shared/schemas";
import type { Server } from "../shared/server";
import type { FilmFollower } from "./follower";
import { element, refill } from "./layer";

const SVG = "http://www.w3.org/2000/svg";
const QUIET = 4;
const LOCAL = /^(localhost|127\.|\[::1\])/;
const infoSchema = z.object({ LocalAddress: z.string().nullish() });
const KEYS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 0, ArrowLeft: 0 };

function qrPicture(text: string): SVGElement {
  const { size, d } = qrPath(text);
  const box = size + QUIET * 2;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `${-QUIET} ${-QUIET} ${box} ${box}`);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", text);
  const paper = document.createElementNS(SVG, "rect");
  for (const [name, value] of [
    ["x", -QUIET],
    ["y", -QUIET],
    ["width", box],
    ["height", box],
  ]) {
    paper.setAttribute(String(name), String(value));
  }
  paper.setAttribute("fill", "#fff");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  svg.append(paper, path);
  return svg;
}

export class Panel {
  private node: HTMLElement | null = null;
  private readonly onKey = (event: KeyboardEvent) => this.key(event);

  constructor(
    private readonly server: Server,
    private readonly follower: FilmFollower,
  ) {}

  toggle(): void {
    if (this.node) this.close();
    else this.open();
  }

  close(): void {
    if (!this.node) return;
    window.removeEventListener("keydown", this.onKey, true);
    this.node.remove();
    this.node = null;
    document.querySelector<HTMLElement>(".lumiglot-button")?.focus();
  }

  private open(): void {
    const panel = element("section", "lumiglot-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Lumiglot");
    const buttons = MODES.map((mode) => {
      const button = element("button", "", t[mode]);
      button.setAttribute("aria-pressed", String(this.follower.mode === mode));
      button.addEventListener("click", () => {
        for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
        this.follower.setMode(mode).catch(() => undefined);
      });
      return button;
    });
    const close = element("button", "", t.close);
    close.addEventListener("click", () => this.close());
    const title = element("h2", "", t.phoneTitle);
    title.style.marginTop = "1.25rem";
    const code = element("div", "");
    panel.append(element("h2", "", t.onScreen), ...buttons, title, code);
    panel.append(element("p", "", t.phoneText), close);
    document.body.append(panel);
    this.node = panel;
    void this.phoneAddress().then((address) =>
      refill(code, [qrPicture(address), element("p", "", address)]),
    );
    // Before Jellyfin, which would seek or close the film with the same keys.
    window.addEventListener("keydown", this.onKey, true);
    (buttons.find((b) => b.getAttribute("aria-pressed") === "true") ?? buttons[0])?.focus();
  }

  /** The address of the phone page. "localhost" means nothing to a phone: the server's own is used. */
  private async phoneAddress(): Promise<string> {
    const here = new URL("../Lumiglot/", window.location.href).href;
    if (!LOCAL.test(window.location.hostname)) return here;
    try {
      const { LocalAddress } = await this.server.get("System/Info/Public", infoSchema);
      return LocalAddress ? `${LocalAddress.replace(/\/$/, "")}/Lumiglot/` : here;
    } catch {
      return here;
    }
  }

  private key(event: KeyboardEvent): void {
    const isBack = event.key === "Escape" || event.key === "GoBack" || event.keyCode === 461;
    const step = KEYS[event.key];
    if (!isBack && step === undefined) {
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (isBack) {
      this.close();
      return;
    }
    const buttons = Array.from(this.node?.querySelectorAll("button") ?? []);
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + (step ?? 0) + buttons.length) % buttons.length]?.focus();
  }
}

import { element } from "./layer";

/** One button among Jellyfin's own player buttons, so a TV remote reaches it like the others. */
export class OsdButton {
  private readonly node: HTMLButtonElement;

  constructor(label: string, onPress: () => void) {
    this.node = element("button", "lumiglot-button autoSize paper-icon-button-light", "L");
    this.node.type = "button";
    this.node.title = `Lumiglot · ${label}`;
    this.node.setAttribute("aria-label", this.node.title);
    this.node.addEventListener("click", (event) => {
      event.stopPropagation();
      onPress();
    });
  }

  /** Puts the button back whenever Jellyfin has drawn its bar again. */
  keep(): void {
    const settings = document.querySelector(
      ".videoOsdBottom:not(.hide) .btnVideoOsdSettings, .videoOsdBottom .btnVideoOsdSettings",
    );
    const bar = settings?.parentElement;
    if (bar && settings && this.node.parentElement !== bar) bar.insertBefore(this.node, settings);
  }
}
